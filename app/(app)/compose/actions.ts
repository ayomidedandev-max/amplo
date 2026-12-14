"use server";

import {
  ACCEPTED_IMAGES,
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
  | { status: "scheduled"; when: string; adjusted: FitMode | null }
  | { status: "error"; message: string };

const MIN_LEAD_MS = 2 * 60 * 1000; // schedule at least 2 minutes ahead
const MAX_LEAD_MS = 75 * 24 * 60 * 60 * 1000; // and at most 75 days ahead

/** Step 1 of an upload: a one-time ticket so the browser can send the photo straight to storage. */
export async function startUpload(
  contentType: string,
  size: number,
): Promise<{ ok: true; path: string; signedUrl: string } | { ok: false; message: string }> {
  const { org } = await requireWorkspace();
  if (!ACCEPTED_IMAGES.includes(contentType))
    return { ok: false, message: "Use a JPG, PNG or WebP photo. Videos are coming soon." };
  if (size > MAX_UPLOAD_BYTES) return { ok: false, message: "That photo is over 50 MB. Choose a smaller one." };
  try {
    return { ok: true, ...(await createUploadTicket(org.id, contentType)) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Couldn't start the upload." };
  }
}

/** Removes a photo the person uploaded but then took out of the post. */
export async function discardUpload(path: string) {
  const { org } = await requireWorkspace();
  if (path.startsWith(`originals/${org.id}/`) && !path.includes("..")) await deleteOriginal(path);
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

  if (accountIds.length === 0) return { status: "error", message: "Choose at least one account to post to." };
  if (uploadPaths.length === 0) return { status: "error", message: "Add a photo. Instagram posts need one." };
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
    .select("id")
    .eq("organization_id", org.id)
    .in("id", accountIds);
  if (accErr) return { status: "error", message: accErr.message };
  if (!accounts || accounts.length !== accountIds.length) {
    return { status: "error", message: "One of those accounts isn't connected to this workspace any more." };
  }

  // 1. Prepare and store the photos now, so a scheduled post has everything it needs later.
  //    In a carousel, every photo takes the first photo's final shape (Instagram's rule).
  const stored: { path: string; publicUrl: string; width: number; height: number; bytes: number }[] = [];
  let adjusted: FitMode | null = null;
  try {
    let targetRatio: number | undefined;
    for (const uploadPath of uploadPaths) {
      const original = await downloadOriginal(org.id, uploadPath);
      const prepared = await prepareForInstagram(original, fit, targetRatio);
      targetRatio ??= prepared.ratio;
      adjusted ??= prepared.adjusted;
      const saved = await storePublicJpeg(org.id, prepared.buffer);
      stored.push({ ...saved, width: prepared.width, height: prepared.height, bytes: prepared.buffer.length });
      await deleteOriginal(uploadPath);
    }
  } catch (err) {
    return { status: "error", message: err instanceof Error ? err.message : "Couldn't process those photos." };
  }

  // 2. Record the post as the signed-in person (RLS checks they belong to this workspace).
  const supabase = await createClient();
  const { data: post, error: postErr } = await supabase
    .from("posts")
    .insert({
      organization_id: org.id,
      created_by: user.id,
      caption,
      status: scheduledAt ? "scheduled" : "publishing",
      scheduled_at: scheduledAt?.toISOString() ?? null,
    })
    .select("id")
    .single();
  if (postErr || !post) return { status: "error", message: postErr?.message ?? "Couldn't save the post." };

  await admin.from("media").insert(
    stored.map((m, position) => ({
      organization_id: org.id,
      post_id: post.id,
      storage_path: m.path,
      public_url: m.publicUrl,
      mime_type: "image/jpeg",
      width: m.width,
      height: m.height,
      bytes: m.bytes,
      position,
      created_by: user.id,
    })),
  );
  const { error: varErr } = await admin
    .from("post_variants")
    .insert(accounts.map((a) => ({ post_id: post.id, social_account_id: a.id, status: "pending" })));
  if (varErr) return { status: "error", message: varErr.message };

  if (scheduledAt) {
    return { status: "scheduled", when: formatInZone(scheduledAt, org.timezone), adjusted };
  }
  const results = await publishPost(post.id);
  return { status: "published", results, adjusted };
}
