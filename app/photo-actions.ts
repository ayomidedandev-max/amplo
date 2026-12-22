"use server";

import { plainMessage } from "@/lib/plain-errors";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { ACCEPTED_IMAGES, createUploadTicket, deleteOriginal, downloadOriginal } from "@/lib/media";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/workspace";

// Profile photos are personal, not tied to a workspace, so they work during onboarding too.
const folder = (userId: string) => `users/${userId}`;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

export async function startPhotoUpload(
  contentType: string,
  size: number,
): Promise<{ ok: true; path: string; signedUrl: string } | { ok: false; message: string }> {
  const user = await requireUser();
  if (!ACCEPTED_IMAGES.includes(contentType)) return { ok: false, message: "Use a JPG, PNG or WebP photo." };
  if (size > MAX_PHOTO_BYTES) return { ok: false, message: "That photo is over 15 MB. Choose a smaller one." };
  try {
    return { ok: true, ...(await createUploadTicket(folder(user.id), contentType)) };
  } catch (err) {
    return { ok: false, message: plainMessage(err, "Couldn't start the upload. Try again.") };
  }
}

export async function savePhoto(
  uploadPath: string,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const user = await requireUser();
  try {
    const original = await downloadOriginal(folder(user.id), uploadPath);
    const jpg = await sharp(original)
      .rotate()
      .resize(320, 320, { fit: "cover", position: "attention" })
      .jpeg({ quality: 86 })
      .toBuffer();
    const admin = createAdminClient();
    const path = `avatars/users/${user.id}.jpg`;
    const { error } = await admin.storage
      .from("media")
      .upload(path, jpg, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
    if (error) throw error;
    const url = `${admin.storage.from("media").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const supabase = await createClient();
    const res = await supabase.auth.updateUser({ data: { photo_url: url, photo_removed: false } });
    if (res.error) throw res.error;
    await deleteOriginal(uploadPath);
    revalidatePath("/", "layout");
    return { ok: true, url };
  } catch (err) {
    return { ok: false, message: plainMessage(err, "Couldn't save the photo. Try again.") };
  }
}

export async function removePhoto() {
  const user = await requireUser();
  await createAdminClient()
    .storage.from("media")
    .remove([`avatars/users/${user.id}.jpg`]);
  const supabase = await createClient();
  await supabase.auth.updateUser({ data: { photo_url: null, photo_removed: true } });
  revalidatePath("/", "layout");
}
