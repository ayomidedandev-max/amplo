"use server";

import { plainMessage, publishProblem } from "@/lib/plain-errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CAPTION_LIMIT, captionFor } from "@/lib/captions";
import { PLATFORM_NAME } from "@/lib/platforms";
import {
  ACCEPTED_IMAGES,
  ACCEPTED_VIDEOS,
  confirmVideo,
  MAX_UPLOAD_BYTES,
  createUploadTicket,
  deleteOriginal,
  downloadOriginal,
  prepareForInstagram,
  storePublicJpeg,
  type FitMode,
} from "@/lib/media";
import { accountHandle } from "@/lib/platforms";
import { type PublishResult } from "@/lib/publisher";
import { blockedBy } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatInZone, zonedTimeToUtc } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";

export type PublishStep = {
  variantId: string;
  postId: string;
  platform: string;
  name: string;
  avatarUrl: string | null;
  isStory: boolean;
};

export type ComposeState =
  | { status: "idle" }
  | { status: "published"; results: PublishResult[]; adjusted: FitMode | null; storyNote?: string }
  | { status: "publishing"; steps: PublishStep[]; postIds: string[]; adjusted: FitMode | null; storyNote?: string }
  | { status: "scheduled"; when: string; adjusted: FitMode | null; edited?: boolean; storyNote?: string }
  | { status: "error"; message: string };

const MIN_LEAD_MS = 2 * 60 * 1000; // schedule at least 2 minutes ahead
const MAX_LEAD_MS = 75 * 24 * 60 * 60 * 1000; // and at most 75 days ahead

/** Step 1 of an upload: a one-time ticket so the browser can send the photo straight to storage. */
export async function startUpload(
  contentType: string,
  size: number,
): Promise<{ ok: true; path: string; signedUrl: string } | { ok: false; message: string }> {
  const { org } = await requireWorkspace();
  const isVideo = ACCEPTED_VIDEOS.includes(contentType);
  if (!ACCEPTED_IMAGES.includes(contentType) && !isVideo)
    return { ok: false, message: "Use a JPG, PNG or WebP photo, or an MP4 or MOV video." };
  if (size > MAX_UPLOAD_BYTES)
    return {
      ok: false,
      message: isVideo
        ? "That video is over 50 MB. Export it smaller (1080p is plenty) and try again."
        : "That photo is over 50 MB. Choose a smaller one.",
    };
  const full = await blockedBy("storageGb", org.id, size / 1024 ** 3);
  if (full) return { ok: false, message: full };
  try {
    return { ok: true, ...(await createUploadTicket(org.id, contentType)) };
  } catch (err) {
    return { ok: false, message: plainMessage(err, "Couldn't start the upload. Try again.") };
  }
}

/** Removes a photo the person uploaded but then took out of the post. */
export async function discardUpload(path: string) {
  const { org } = await requireWorkspace();
  if ((path.startsWith(`originals/${org.id}/`) || path.startsWith(`videos/${org.id}/`)) && !path.includes(".."))
    await deleteOriginal(path);
}

export async function savePost(_prev: ComposeState, formData: FormData): Promise<ComposeState> {
  const { user, org } = await requireWorkspace();

  const when = String(formData.get("when") || "now");
  // "Save draft": keep whatever's there so far; nothing is checked against the platforms until it's posted.
  const asDraft = formData.get("intent") === "draft";
  const accountIds = formData.getAll("accounts").map(String).filter(Boolean);
  const uploadPaths = formData.getAll("upload_path").map(String).filter(Boolean);
  const fit: FitMode = formData.get("fit") === "fit" ? "fit" : "crop";
  const hashtags = String(formData.get("hashtags") || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
  const captionBody = String(formData.get("caption") || "").trim();
  let caption = captionBody;
  if (hashtags.length) caption = `${caption}\n\n${hashtags.join(" ")}`.trim();
  // "Change it for each platform": a platform can have its own caption and/or leave out the hashtags.
  const perPlatform = formData.get("pcustom") === "1";
  const platformCaption = (platform: string) =>
    perPlatform
      ? captionFor({
          main: captionBody,
          own: formData.get(`pcu_${platform}`) === "1" ? String(formData.get(`pc_${platform}`) || "") : null,
          tags: hashtags,
          withTags: formData.get(`pt_${platform}`) !== "0",
        })
      : caption;

  // A video post: one video, no photos. "existing:<mediaId>" when editing a post that already has it.
  const videoRef = String(formData.get("video_path") || "");
  let videoMeta: { duration: number; width: number; height: number } | null = null;
  try {
    videoMeta = videoRef ? JSON.parse(String(formData.get("video_meta") || "null")) : null;
  } catch {
    videoMeta = null;
  }
  const requestedFormat = String(formData.get("format") || "feed");
  const format: "feed" | "reel" | "story" = videoRef
    ? requestedFormat === "story"
      ? "story"
      : "reel"
    : requestedFormat === "story"
      ? "story"
      : "feed";

  if (accountIds.length === 0 && !asDraft)
    return { status: "error", message: "Choose at least one account to post to." };
  if (videoRef && uploadPaths.length > 0)
    return { status: "error", message: "A post can have photos or one video, not both." };
  // Instagram extras: collaborators (feed, carousel, Reel) and people tags.
  const usernames = (field: string) =>
    String(formData.get(field) || "")
      .split(/[\s,]+/)
      .map((u) => u.replace(/^@+/, "").trim().toLowerCase())
      .filter(Boolean);
  const collaborators = [...new Set(usernames("collaborators"))];
  const userTags = [...new Set(usernames("user_tags"))];
  const badName = [...collaborators, ...userTags].find((u) => !/^[a-z0-9._]{1,30}$/.test(u));
  if (badName) return { status: "error", message: `“${badName}” isn't a valid Instagram username.` };
  if (collaborators.length > 3) return { status: "error", message: "Instagram allows up to 3 collaborators." };
  if (userTags.length > 20) return { status: "error", message: "Instagram allows up to 20 tagged people." };
  const alsoStory = formData.get("also_story") === "1" && format !== "story";
  const ttDraft = formData.get("tt_mode") === "draft";
  const tiktokSettings =
    formData.get("tt_privacy") || ttDraft
      ? {
          mode: (ttDraft ? "draft" : "direct") as "draft" | "direct",
          auto_add_music: formData.get("tt_music") === "1",
          privacy_level: String(formData.get("tt_privacy") || ""),
          disable_comment: formData.get("tt_comment") !== "1",
          disable_duet: formData.get("tt_duet") !== "1",
          disable_stitch: formData.get("tt_stitch") !== "1",
        }
      : null;
  if (videoRef && !videoRef.startsWith("existing:")) {
    const d = Number(videoMeta?.duration ?? 0);
    if (format === "story" && d > 60)
      return {
        status: "error",
        message: "Instagram Stories can be up to 60 seconds. Trim the video or post it as a Reel.",
      };
    if (format === "reel" && d > 0 && (d < 3 || d > 900))
      return { status: "error", message: "Reels must be between 3 seconds and 15 minutes long." };
  }
  if (uploadPaths.length > 10) return { status: "error", message: "Instagram allows up to 10 photos per post." };
  if (hashtags.length > 30) return { status: "error", message: "Instagram allows at most 30 hashtags." };

  let scheduledAt: Date | null = null;
  if (asDraft) {
    // A draft can remember a planned time, but doesn't need one.
    const planned = when === "later" ? zonedTimeToUtc(String(formData.get("scheduled_at") || ""), org.timezone) : null;
    scheduledAt = planned && planned.getTime() > Date.now() ? planned : null;
  } else if (when === "later") {
    scheduledAt = zonedTimeToUtc(String(formData.get("scheduled_at") || ""), org.timezone);
    if (!scheduledAt) return { status: "error", message: "Pick a date and time for the post." };
    const lead = scheduledAt.getTime() - Date.now();
    if (lead < MIN_LEAD_MS)
      return { status: "error", message: "Pick a time at least 2 minutes from now, or choose Post now." };
    if (lead > MAX_LEAD_MS) return { status: "error", message: "You can schedule up to 75 days ahead." };
  }

  const admin = createAdminClient();
  const { data: accounts, error: accErr } = await admin
    .from("social_accounts")
    .select("id, platform")
    .eq("organization_id", org.id)
    .in("id", accountIds);
  if (accErr) return { status: "error", message: accErr.message };
  if (!accounts || accounts.length !== accountIds.length) {
    return { status: "error", message: "One of those accounts isn't connected to this workspace any more." };
  }
  if (asDraft && !caption.trim() && uploadPaths.length === 0 && !videoRef)
    return { status: "error", message: "Write something or add a photo before saving a draft." };
  for (const p of new Set(accounts.map((a) => a.platform as string))) {
    const limit = CAPTION_LIMIT[p] ?? 2200;
    if (platformCaption(p).length > limit)
      return {
        status: "error",
        message: `${PLATFORM_NAME[p] ?? p} captions can be at most ${limit.toLocaleString("en")} characters, hashtags included.`,
      };
  }
  if (!asDraft && accounts.some((a) => a.platform === "tiktok")) {
    if (!tiktokSettings) return { status: "error", message: "Choose who can see the TikTok post." };
    if (uploadPaths.length === 0 && !videoRef)
      return { status: "error", message: "TikTok posts need a video or photos." };
    if (!ttDraft && formData.get("tt_consent") !== "1")
      return { status: "error", message: "Tick the box agreeing to TikTok's Music Usage Confirmation." };
  }
  if (!asDraft && uploadPaths.length === 0 && !videoRef && accounts.some((a) => a.platform === "instagram"))
    return { status: "error", message: "Add a photo or video. Instagram posts need one." };

  // A post added from an event's page stays linked to that event.
  let eventId: string | null = null;
  const eventRef = String(formData.get("event_id") || "");
  if (eventRef) {
    const { data: ev } = await admin
      .from("events")
      .select("id")
      .eq("id", eventRef)
      .eq("organization_id", org.id)
      .maybeSingle();
    eventId = ev?.id ?? null;
  }

  // Editing a scheduled post? Make sure it's ours and hasn't started publishing.
  const editId = String(formData.get("edit_post_id") || "");
  const supabase = await createClient();
  let alreadyScheduled = false;
  let existingMedia: {
    id: string;
    storage_path: string;
    public_url: string;
    width: number;
    height: number;
    bytes: number;
    kind: string;
    mime_type: string;
    duration_seconds: number | null;
  }[] = [];
  if (editId) {
    const { data: editing } = await supabase
      .from("posts")
      .select("id, status, deleted_at")
      .eq("id", editId)
      .eq("organization_id", org.id)
      .maybeSingle();
    if (!editing || editing.deleted_at) return { status: "error", message: "That post no longer exists." };
    if (!["scheduled", "draft", "failed"].includes(editing.status)) {
      return { status: "error", message: "This post has already started publishing, so it can't be edited any more." };
    }
    alreadyScheduled = editing.status === "scheduled";
    const { data } = await admin
      .from("media")
      .select("id, storage_path, public_url, width, height, bytes, kind, mime_type, duration_seconds")
      .eq("post_id", editId);
    existingMedia = (data ?? []) as typeof existingMedia;
  }

  // Scheduling one more? A post that's already scheduled keeps its place.
  if (scheduledAt && !asDraft && !alreadyScheduled) {
    const full = await blockedBy("scheduled", org.id);
    if (full) return { status: "error", message: full };
  }

  // Photos and videos picked from the Library ("library:<mediaId>").
  const libraryIds = [...uploadPaths, videoRef ?? ""]
    .filter((r) => r.startsWith("library:"))
    .map((r) => r.slice("library:".length));
  let libraryMedia: typeof existingMedia = [];
  if (libraryIds.length) {
    const { data } = await admin
      .from("media")
      .select("id, storage_path, public_url, width, height, bytes, kind, mime_type, duration_seconds")
      .eq("organization_id", org.id)
      .in("id", libraryIds);
    libraryMedia = (data ?? []) as typeof existingMedia;
  }

  // 1. Prepare and store the photos now, so a scheduled post has everything it needs later.
  //    In a carousel, every photo takes the first photo's final shape (Instagram's rule).
  //    Items are either new uploads ("originals/…") or photos the post already has ("existing:<id>").
  type Item = {
    reuseId?: string;
    path: string;
    publicUrl: string;
    width: number;
    height: number;
    bytes: number;
    kind?: "image" | "video";
    mime?: string;
    duration?: number | null;
  };
  const items: Item[] = [];
  const originalsToDelete: string[] = [];
  let adjusted: FitMode | null = null;
  try {
    // Stories are tall (9:16); feed posts keep Instagram's 4:5 to 1.91:1 range.
    let targetRatio: number | undefined = format === "story" ? 9 / 16 : undefined;
    if (videoRef) {
      if (videoRef.startsWith("library:")) {
        // The same video file, attached to this post as well (it's only deleted once nothing uses it).
        const m = libraryMedia.find((x) => x.id === videoRef.slice("library:".length) && x.kind === "video");
        if (!m)
          return { status: "error", message: "That video is no longer in the Library. Remove it and add it again." };
        items.push({
          path: m.storage_path,
          publicUrl: m.public_url,
          width: m.width,
          height: m.height,
          bytes: m.bytes,
          kind: "video",
          mime: m.mime_type,
          duration: m.duration_seconds,
        });
      } else if (videoRef.startsWith("existing:")) {
        const m = existingMedia.find((x) => x.id === videoRef.slice("existing:".length) && x.kind === "video");
        if (!m) return { status: "error", message: "The video is no longer available. Remove it and add it again." };
        items.push({
          reuseId: m.id,
          path: m.storage_path,
          publicUrl: m.public_url,
          width: m.width,
          height: m.height,
          bytes: m.bytes,
          kind: "video",
        });
      } else {
        const v = await confirmVideo(org.id, videoRef);
        items.push({
          path: videoRef,
          publicUrl: v.publicUrl,
          width: Math.round(Number(videoMeta?.width ?? 0)) || 0,
          height: Math.round(Number(videoMeta?.height ?? 0)) || 0,
          bytes: v.bytes,
          kind: "video",
          mime: videoRef.endsWith(".mov") ? "video/quicktime" : "video/mp4",
          duration: Number(videoMeta?.duration ?? 0) || null,
        });
      }
    }
    for (const ref of uploadPaths) {
      if (ref.startsWith("library:")) {
        // Library photos keep their own shape, so fit a fresh copy to this post (the Library copy stays).
        const m = libraryMedia.find((x) => x.id === ref.slice("library:".length) && x.kind !== "video");
        if (!m) return { status: "error", message: "A photo is no longer in the Library. Remove it and try again." };
        const { data: blob } = await admin.storage.from("media").download(m.storage_path);
        if (!blob) throw new Error("Couldn't read a photo from the Library.");
        const prepared = await prepareForInstagram(Buffer.from(await blob.arrayBuffer()), fit, targetRatio);
        targetRatio ??= prepared.ratio;
        adjusted ??= prepared.adjusted;
        const saved = await storePublicJpeg(org.id, prepared.buffer);
        items.push({ ...saved, width: prepared.width, height: prepared.height, bytes: prepared.buffer.length });
        continue;
      }
      if (ref.startsWith("existing:")) {
        const m = existingMedia.find((x) => x.id === ref.slice("existing:".length));
        if (!m)
          return { status: "error", message: "One of the photos is no longer available. Remove it and try again." };
        const ratio = m.width / m.height;
        if (targetRatio === undefined || Math.abs(ratio - targetRatio) / targetRatio < 0.01) {
          targetRatio ??= ratio;
          items.push({
            reuseId: m.id,
            path: m.storage_path,
            publicUrl: m.public_url,
            width: m.width,
            height: m.height,
            bytes: m.bytes,
          });
          continue;
        }
        // Shape no longer matches the (new) cover: re-fit it from the stored copy.
        const { data: blob } = await admin.storage.from("media").download(m.storage_path);
        if (!blob) throw new Error("Couldn't read one of the existing photos.");
        const prepared = await prepareForInstagram(Buffer.from(await blob.arrayBuffer()), fit, targetRatio);
        adjusted ??= prepared.adjusted;
        const saved = await storePublicJpeg(org.id, prepared.buffer);
        items.push({ ...saved, width: prepared.width, height: prepared.height, bytes: prepared.buffer.length });
        continue;
      }
      const original = await downloadOriginal(org.id, ref);
      const prepared = await prepareForInstagram(original, fit, targetRatio);
      targetRatio ??= prepared.ratio;
      adjusted ??= prepared.adjusted;
      const saved = await storePublicJpeg(org.id, prepared.buffer);
      items.push({ ...saved, width: prepared.width, height: prepared.height, bytes: prepared.buffer.length });
      originalsToDelete.push(ref);
    }
  } catch (err) {
    return { status: "error", message: plainMessage(err, "Couldn't process those photos. Try again.") };
  }

  // 2. Save the post. The workspace was checked by requireWorkspace() above.
  //    An edit only goes through if the post is still "scheduled" (the timer may have just picked it up).
  let postId: string;
  if (editId) {
    const { data: updated } = await admin
      .from("posts")
      .update({
        caption,
        format,
        collaborators: format === "story" ? [] : collaborators,
        user_tags: userTags,
        tiktok_settings: tiktokSettings,
        status: asDraft ? "draft" : scheduledAt ? "scheduled" : "publishing",
        scheduled_at: scheduledAt?.toISOString() ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", editId)
      .in("status", ["scheduled", "draft", "failed"])
      .select("id");
    if (!updated || updated.length === 0) {
      return {
        status: "error",
        message: "This post started publishing while you were editing, so your changes weren't saved.",
      };
    }
    postId = editId;
    // Photos: keep the reused ones (in their new order), drop the rest.
    const keep = new Set(items.filter((i) => i.reuseId).map((i) => i.reuseId!));
    const dropped = existingMedia.filter((m) => !keep.has(m.id));
    if (dropped.length) {
      await admin
        .from("media")
        .delete()
        .in(
          "id",
          dropped.map((m) => m.id),
        );
      const { data: stillUsed } = await admin
        .from("media")
        .select("storage_path")
        .in(
          "storage_path",
          dropped.map((m) => m.storage_path),
        );
      const used = new Set((stillUsed ?? []).map((x) => x.storage_path));
      const files = dropped.map((m) => m.storage_path).filter((x) => !used.has(x));
      if (files.length) await admin.storage.from("media").remove(files);
    }
    await admin.from("post_variants").delete().eq("post_id", postId).neq("status", "published");
  } else {
    const { data: post, error: postErr } = await admin
      .from("posts")
      .insert({
        organization_id: org.id,
        created_by: user.id,
        caption,
        format,
        collaborators: format === "story" ? [] : collaborators,
        user_tags: userTags,
        tiktok_settings: tiktokSettings,
        status: asDraft ? "draft" : scheduledAt ? "scheduled" : "publishing",
        scheduled_at: scheduledAt?.toISOString() ?? null,
        event_id: eventId,
      })
      .select("id")
      .single();
    if (postErr || !post) return { status: "error", message: postErr?.message ?? "Couldn't save the post." };
    postId = post.id;
  }

  for (const [position, item] of items.entries()) {
    if (item.reuseId) {
      await admin.from("media").update({ position }).eq("id", item.reuseId);
    } else {
      await admin.from("media").insert({
        organization_id: org.id,
        post_id: postId,
        storage_path: item.path,
        public_url: item.publicUrl,
        mime_type: item.mime ?? "image/jpeg",
        kind: item.kind ?? "image",
        duration_seconds: item.duration ?? null,
        width: item.width || null,
        height: item.height || null,
        bytes: item.bytes,
        position,
        created_by: user.id,
      });
    }
  }
  if (originalsToDelete.length) await Promise.all(originalsToDelete.map(deleteOriginal));

  if (accounts.length) {
    const { error: varErr } = await admin.from("post_variants").insert(
      accounts.map((a) => {
        const own = platformCaption(a.platform);
        return { post_id: postId, social_account_id: a.id, status: "pending", caption: own === caption ? null : own };
      }),
    );
    if (varErr) return { status: "error", message: varErr.message };
  }

  // "Also share to Story": a linked Story post for the Instagram accounts, going out at the same time.
  const storyNote = await syncCompanionStory({
    parentId: postId,
    enabled: alsoStory && !asDraft,
    orgId: org.id,
    userId: user.id,
    instagramIds: accounts.filter((a) => a.platform === "instagram").map((a) => a.id),
    first: items[0],
    scheduledAt,
    userTags,
  });

  if (asDraft) {
    revalidatePath("/home");
    redirect(eventId ? `/events/${eventId}?msg=draft` : "/home?msg=draft#drafts");
  }
  if (scheduledAt) {
    return {
      status: "scheduled",
      when: formatInZone(scheduledAt, org.timezone),
      adjusted,
      edited: !!editId,
      storyNote: storyNote.message,
    };
  }
  // Post now: hand back the list of accounts; the screen publishes them one by one with a progress bar.
  const postIds = [postId, ...(storyNote.childId ? [storyNote.childId] : [])];
  const { data: rows } = await admin
    .from("post_variants")
    .select("id, post_id, social_accounts(platform, username, avatar_url)")
    .in("post_id", postIds);
  const steps: PublishStep[] = postIds.flatMap((pid) =>
    (rows ?? [])
      .filter((r) => r.post_id === pid)
      .map((r) => {
        const a = (Array.isArray(r.social_accounts) ? r.social_accounts[0] : r.social_accounts) as {
          platform: string;
          username: string | null;
          avatar_url: string | null;
        } | null;
        return {
          variantId: r.id as string,
          postId: pid,
          platform: a?.platform ?? "",
          name: accountHandle(a?.platform ?? "", a?.username ?? null),
          avatarUrl: a?.avatar_url ?? null,
          isStory: pid !== postId,
        };
      }),
  );
  return { status: "publishing", steps, postIds, adjusted, storyNote: storyNote.message };
}

/** Saves the current hashtags as a named set for the workspace. */
export async function saveHashtagSet(
  name: string,
  tags: string[],
): Promise<{ ok: true; set: { id: string; name: string; tags: string[] } } | { ok: false; message: string }> {
  const { user, org } = await requireWorkspace();
  const clean = Array.from(new Set(tags.map((t) => t.trim()).filter((t) => /^#[\p{L}\p{N}_]+$/u.test(t)))).slice(0, 30);
  const label = name.trim().slice(0, 40);
  if (!label) return { ok: false, message: "Give the set a name." };
  if (clean.length === 0) return { ok: false, message: "Add some hashtags first." };
  const full = await blockedBy("hashtagSets", org.id);
  if (full) return { ok: false, message: full };
  const { data, error } = await createAdminClient()
    .from("hashtag_sets")
    .insert({ organization_id: org.id, name: label, tags: clean, created_by: user.id })
    .select("id, name, tags")
    .single();
  if (error || !data) return { ok: false, message: error?.message ?? "Couldn't save the set." };
  return { ok: true, set: data as { id: string; name: string; tags: string[] } };
}

/**
 * Keeps the linked Story in step with its main post: removes an old one that hasn't gone out, then (if asked)
 * creates a fresh one. Photos: the cover photo, made tall (9:16) and kept whole. Video: the same video if it's
 * 60 seconds or shorter.
 */
async function syncCompanionStory(opts: {
  parentId: string;
  enabled: boolean;
  orgId: string;
  userId: string;
  instagramIds: string[];
  first?: { publicUrl: string; kind?: "image" | "video"; duration?: number | null; path: string; bytes: number };
  scheduledAt: Date | null;
  userTags: string[];
}): Promise<{ childId?: string; message?: string }> {
  const admin = createAdminClient();
  await admin
    .from("posts")
    .delete()
    .eq("parent_post_id", opts.parentId)
    .in("status", ["scheduled", "draft", "publishing"]);
  if (!opts.enabled) return {};
  if (opts.instagramIds.length === 0) return { message: "Stories are Instagram only, so no Story was added." };
  if (!opts.first) return { message: "A Story needs a photo or video, so no Story was added." };

  let media: Record<string, unknown>;
  if (opts.first.kind === "video") {
    const d = Number(opts.first.duration ?? 0);
    if (d > 60) return { message: "The video is over 60 seconds, too long for a Story, so only the Reel will post." };
    media = {
      storage_path: opts.first.path,
      public_url: opts.first.publicUrl,
      mime_type: opts.first.path.endsWith(".mov") ? "video/quicktime" : "video/mp4",
      kind: "video",
      duration_seconds: opts.first.duration ?? null,
      bytes: opts.first.bytes,
    };
  } else {
    const res = await fetch(opts.first.publicUrl);
    if (!res.ok) return { message: "Couldn't prepare the Story picture, so no Story was added." };
    const prepared = await prepareForInstagram(Buffer.from(await res.arrayBuffer()), "fit", 9 / 16);
    const saved = await storePublicJpeg(opts.orgId, prepared.buffer);
    media = {
      storage_path: saved.path,
      public_url: saved.publicUrl,
      mime_type: "image/jpeg",
      kind: "image",
      width: prepared.width,
      height: prepared.height,
      bytes: prepared.buffer.length,
    };
  }
  const { data: child, error } = await admin
    .from("posts")
    .insert({
      organization_id: opts.orgId,
      created_by: opts.userId,
      caption: "",
      format: "story",
      user_tags: opts.userTags,
      parent_post_id: opts.parentId,
      status: opts.scheduledAt ? "scheduled" : "publishing",
      scheduled_at: opts.scheduledAt?.toISOString() ?? null,
    })
    .select("id")
    .single();
  if (error || !child) return { message: "Couldn't add the Story." };
  await admin
    .from("media")
    .insert({ ...media, organization_id: opts.orgId, post_id: child.id, position: 0, created_by: opts.userId });
  await admin
    .from("post_variants")
    .insert(opts.instagramIds.map((id) => ({ post_id: child.id, social_account_id: id, status: "pending" })));
  return { childId: child.id };
}

export type TikTokCreator =
  | {
      ok: true;
      nickname: string;
      privacyOptions: string[];
      commentDisabled: boolean;
      duetDisabled: boolean;
      stitchDisabled: boolean;
      maxVideoSeconds: number;
    }
  | { ok: false; message: string };

/** What a connected TikTok account allows right now (TikTok asks apps to check this before each post). */
export async function tiktokCreatorInfo(accountId: string): Promise<TikTokCreator> {
  const { org } = await requireWorkspace();
  const admin = createAdminClient();
  const { data: account } = await admin
    .from("social_accounts")
    .select("id, access_token_encrypted, token_expires_at")
    .eq("id", accountId)
    .eq("organization_id", org.id)
    .eq("platform", "tiktok")
    .maybeSingle();
  if (!account) return { ok: false, message: "That TikTok account isn't connected any more." };
  try {
    const { getCreatorInfo } = await import("@/lib/tiktok");
    const { tiktokAccessToken } = await import("@/lib/tiktok-token");
    const info = await getCreatorInfo(await tiktokAccessToken(account));
    return {
      ok: true,
      nickname: info.creator_nickname,
      privacyOptions: info.privacy_level_options,
      commentDisabled: info.comment_disabled,
      duetDisabled: info.duet_disabled,
      stitchDisabled: info.stitch_disabled,
      maxVideoSeconds: info.max_video_post_duration_sec,
    };
  } catch (err) {
    return { ok: false, message: publishProblem("tiktok", err) };
  }
}

/** Checks a post copy belongs to the signed-in person's workspace. */
async function ownVariant(variantId: string) {
  const { org } = await requireWorkspace();
  const { data } = await createAdminClient()
    .from("post_variants")
    .select("id, posts!inner(organization_id)")
    .eq("id", variantId)
    .eq("posts.organization_id", org.id)
    .maybeSingle();
  return Boolean(data);
}

/** Post now screen: publish to one account. */
export async function publishStep(variantId: string): Promise<PublishResult> {
  if (!(await ownVariant(variantId))) return { username: "", ok: false, error: "Not found" };
  const { publishVariant } = await import("@/lib/publisher");
  return publishVariant(variantId);
}

/** Post now screen: check on an account that's still processing (videos, TikTok). */
export async function pollStep(variantId: string): Promise<PublishResult> {
  if (!(await ownVariant(variantId))) return { username: "", ok: false, error: "Not found" };
  const { pollVariant } = await import("@/lib/publisher");
  return pollVariant(variantId);
}

/** Post now screen: everything's done, so set the posts' status and tell the rest of the team. */
export async function finishPublishing(postIds: string[]) {
  const { user, org } = await requireWorkspace();
  const { finishPost } = await import("@/lib/publisher");
  const { data } = await createAdminClient().from("posts").select("id").in("id", postIds).eq("organization_id", org.id);
  for (const p of data ?? []) await finishPost(p.id as string, user.id);
  revalidatePath("/home");
}
