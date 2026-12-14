// Prepares uploaded photos for Instagram and stores them publicly.
import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_IMAGES = ["image/jpeg", "image/png", "image/webp"];
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export { prepareForInstagram, type FitMode } from "./image";

/** A storage path in the workspace's private-ish "originals" area, plus a one-time upload ticket. */
export async function createUploadTicket(organizationId: string, contentType: string) {
  const ext = EXT[contentType];
  if (!ext) throw new Error("Use a JPG, PNG or WebP photo.");
  const path = `originals/${organizationId}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("media").createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Couldn't prepare the upload: ${error?.message ?? "unknown error"}`);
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
  if (error) throw new Error(`Upload failed: ${error.message}`);
  const { data } = admin.storage.from("media").getPublicUrl(path);
  return { path, publicUrl: data.publicUrl };
}
