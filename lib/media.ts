// Prepares uploaded photos for Instagram and stores them publicly.
import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // keep under Vercel's ~4.5 MB request cap
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

/**
 * Instagram accepts JPEG only, with an aspect ratio between 4:5 (portrait) and 1.91:1 (landscape).
 * We convert, gently centre-crop anything outside that range, and cap the width at 1440 px.
 */
export async function prepareForInstagram(file: File) {
  if (!ACCEPTED.includes(file.type)) throw new Error("Use a JPG, PNG or WebP photo.");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("That photo is over 4 MB. Try a smaller one.");

  const input = Buffer.from(await file.arrayBuffer());
  const image = sharp(input, { failOn: "error" }).rotate(); // respect phone camera orientation
  const meta = await image.metadata();
  let width = meta.autoOrient?.width ?? meta.width ?? 0;
  let height = meta.autoOrient?.height ?? meta.height ?? 0;
  if (!width || !height) throw new Error("Couldn't read that photo.");

  const ratio = width / height;
  let pipeline = image;
  if (ratio < 0.8) {
    const h = Math.round(width / 0.8);
    pipeline = pipeline.extract({ left: 0, top: Math.round((height - h) / 2), width, height: h });
    height = h;
  } else if (ratio > 1.91) {
    const w = Math.round(height * 1.91);
    pipeline = pipeline.extract({ left: Math.round((width - w) / 2), top: 0, width: w, height });
    width = w;
  }
  if (width > 1440) {
    height = Math.round((height * 1440) / width);
    width = 1440;
  }
  const output = await pipeline.resize(width, height).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return { buffer: output, width, height, cropped: ratio < 0.8 || ratio > 1.91 };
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
