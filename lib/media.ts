// Prepares uploaded photos for Instagram and stores them publicly.
import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_IMAGES = ["image/jpeg", "image/png", "image/webp"];
export const ACCEPTED_VIDEOS = ["video/mp4", "video/quicktime"];
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};

export { prepareForInstagram, type FitMode } from "./image";

/**
 * A storage path plus a one-time upload ticket. Photos go to "originals/" (they're processed before posting);
 * videos go straight to their public home under "videos/" (Instagram and LinkedIn fetch them as they are).
 */
export async function createUploadTicket(organizationId: string, contentType: string) {
  const ext = EXT[contentType];
  if (!ext) throw new Error("Use a JPG, PNG or WebP photo, or an MP4 or MOV video.");
  const folder = ACCEPTED_VIDEOS.includes(contentType) ? "videos" : "originals";
  const path = `${folder}/${organizationId}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("media").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[media] prepare upload:", error?.message);
    throw new Error("Couldn't start the upload. Try again.");
  }
  return { path, signedUrl: data.signedUrl };
}

export async function downloadOriginal(organizationId: string, path: string): Promise<Buffer> {
  if (!path.startsWith(`originals/${organizationId}/`) || path.includes(".."))
    throw new Error("That upload doesn't belong to this workspace.");
  const { data, error } = await createAdminClient().storage.from("media").download(path);
  if (error || !data) throw new Error("The upload didn't finish. Please choose the photo again.");
  if (data.size > MAX_UPLOAD_BYTES) throw new Error("That file is over 50 MB.");
  return Buffer.from(await data.arrayBuffer());
}

export async function deleteOriginal(path: string) {
  await createAdminClient().storage.from("media").remove([path]);
}

export async function storePublicJpeg(organizationId: string, buffer: Buffer) {
  const admin = createAdminClient();
  const path = `${organizationId}/${randomUUID()}.jpg`;
  const { error } = await admin.storage.from("media").upload(path, buffer, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    console.error("[media] upload:", error.message);
    throw new Error("The upload didn't finish. Try again.");
  }
  const { data } = admin.storage.from("media").getPublicUrl(path);
  return { path, publicUrl: data.publicUrl };
}

/** Checks an uploaded video exists in this workspace's folder; returns its public link and size. */
export async function confirmVideo(organizationId: string, path: string) {
  const prefix = `videos/${organizationId}/`;
  if (!path.startsWith(prefix) || path.includes("..")) throw new Error("That video doesn't belong to this workspace.");
  const admin = createAdminClient();
  const name = path.slice(prefix.length);
  const { data } = await admin.storage.from("media").list(prefix.slice(0, -1), { search: name, limit: 1 });
  const file = data?.find((f) => f.name === name);
  if (!file) throw new Error("The video upload didn't finish. Please choose it again.");
  const bytes = Number((file.metadata as { size?: number } | null)?.size ?? 0);
  if (bytes > MAX_UPLOAD_BYTES) throw new Error("That video is over 50 MB.");
  return { publicUrl: admin.storage.from("media").getPublicUrl(path).data.publicUrl, bytes };
}
