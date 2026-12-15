"use server";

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
import { publishPost, type PublishResult } from "@/lib/publisher";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatInZone, zonedTimeToUtc } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";

export type ComposeState =
  | { status: "idle" }
  | { status: "published"; results: PublishResult[]; adjusted: FitMode | null }
  | { status: "scheduled"; when: string; adjusted: FitMode | null; edited?: boolean }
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
  try {
    return { ok: true, ...(await createUploadTicket(org.id, contentType)) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Couldn't start the upload." };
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
  const accountIds = formData.getAll("accounts").map(String).filter(Boolean);
  const uploadPaths = formData.getAll("upload_path").map(String).filter(Boolean);
  const fit: FitMode = formData.get("fit") === "fit" ? "fit" : "crop";
  const hashtags = String(formData.get("hashtags") || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
  let caption = String(formData.get("caption") || "").trim();
  if (hashtags.length) caption = `${caption}\n\n${hashtags.join(" ")}`.trim();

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

  if (accountIds.length === 0) return { status: "error", message: "Choose at least one account to post to." };
  if (videoRef && uploadPaths.length > 0)
    return { status: "error", message: "A post can have photos or one video, not both." };
  if (format === "story" && uploadPaths.length > 1)
    return { status: "error", message: "A Story is one photo or one video. Remove the extra photos." };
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
  if (caption.length > 2200)
    return { status: "error", message: "Instagram captions can be at most 2,200 characters, hashtags included." };
  if (hashtags.length > 30) return { status: "error", message: "Instagram allows at most 30 hashtags." };

  let scheduledAt: Date | null = null;
  if (when === "later") {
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
  if (uploadPaths.length === 0 && !videoRef && accounts.some((a) => a.platform === "instagram"))
    return { status: "error", message: "Add a photo or video. Instagram posts need one (LinkedIn can be text only)." };

  // Editing a scheduled post? Make sure it's ours and hasn't started publishing.
  const editId = String(formData.get("edit_post_id") || "");
  const supabase = await createClient();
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
    if (editing.status !== "scheduled" && editing.status !== "draft") {
      return { status: "error", message: "This post has already started publishing, so it can't be edited any more." };
    }
    const { data } = await admin
      .from("media")
      .select("id, storage_path, public_url, width, height, bytes, kind, mime_type, duration_seconds")
      .eq("post_id", editId);
    existingMedia = (data ?? []) as typeof existingMedia;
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
      if (videoRef.startsWith("existing:")) {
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
    return { status: "error", message: err instanceof Error ? err.message : "Couldn't process those photos." };
  }

  // 2. Save the post. A new post is created as the signed-in person (RLS checks the workspace).
  //    An edit only goes through if the post is still "scheduled" (the timer may have just picked it up).
  let postId: string;
  if (editId) {
    const { data: updated } = await admin
      .from("posts")
      .update({
        caption,
        format,
        status: scheduledAt ? "scheduled" : "publishing",
        scheduled_at: scheduledAt?.toISOString() ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", editId)
      .in("status", ["scheduled", "draft"])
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
    const { data: post, error: postErr } = await supabase
      .from("posts")
      .insert({
        organization_id: org.id,
        created_by: user.id,
        caption,
        format,
        status: scheduledAt ? "scheduled" : "publishing",
        scheduled_at: scheduledAt?.toISOString() ?? null,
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

  const { error: varErr } = await admin
    .from("post_variants")
    .insert(accounts.map((a) => ({ post_id: postId, social_account_id: a.id, status: "pending" })));
  if (varErr) return { status: "error", message: varErr.message };

  if (scheduledAt) {
    return { status: "scheduled", when: formatInZone(scheduledAt, org.timezone), adjusted, edited: !!editId };
  }
  const results = await publishPost(postId, { actorId: user.id });
  return { status: "published", results, adjusted };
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hashtag_sets")
    .insert({ organization_id: org.id, name: label, tags: clean, created_by: user.id })
    .select("id, name, tags")
    .single();
  if (error || !data) return { ok: false, message: error?.message ?? "Couldn't save the set." };
  return { ok: true, set: data as { id: string; name: string; tags: string[] } };
}
