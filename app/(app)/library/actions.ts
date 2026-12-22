"use server";

import { plainMessage } from "@/lib/plain-errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { confirmVideo, deleteOriginal, downloadOriginal, storePublicJpeg } from "@/lib/media";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/workspace";

export type LibraryUpload = {
  path: string;
  kind: "image" | "video";
  width?: number;
  height?: number;
  duration?: number;
  mime?: string;
};

/**
 * Saves uploads straight into the Library (not attached to any post yet).
 * Photos are kept in their own shape, just resized; they're fitted to each platform when used in a post.
 */
export async function saveToLibrary(
  items: LibraryUpload[],
): Promise<{ ok: true; saved: number } | { ok: false; message: string }> {
  const { user, org } = await requireWorkspace();
  const admin = createAdminClient();
  let saved = 0;
  try {
    for (const it of items.slice(0, 20)) {
      if (it.kind === "image") {
        const original = await downloadOriginal(org.id, it.path);
        const img = sharp(original).rotate().resize(2160, 2160, { fit: "inside", withoutEnlargement: true });
        const { data, info } = await img.jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
        const stored = await storePublicJpeg(org.id, data);
        const { error } = await admin.from("media").insert({
          organization_id: org.id,
          post_id: null,
          storage_path: stored.path,
          public_url: stored.publicUrl,
          mime_type: "image/jpeg",
          kind: "image",
          width: info.width,
          height: info.height,
          bytes: data.length,
          created_by: user.id,
        });
        if (error) throw error;
        await deleteOriginal(it.path);
      } else {
        const v = await confirmVideo(org.id, it.path);
        const { error } = await admin.from("media").insert({
          organization_id: org.id,
          post_id: null,
          storage_path: it.path,
          public_url: v.publicUrl,
          mime_type: it.path.endsWith(".mov") ? "video/quicktime" : "video/mp4",
          kind: "video",
          width: Math.round(it.width ?? 0) || null,
          height: Math.round(it.height ?? 0) || null,
          duration_seconds: it.duration ?? null,
          bytes: v.bytes,
          created_by: user.id,
        });
        if (error) throw error;
      }
      saved++;
    }
  } catch (err) {
    revalidatePath("/library");
    return { ok: false, message: plainMessage(err, "Couldn't save to the Library. Try again.") };
  }
  revalidatePath("/library");
  return { ok: true, saved };
}

/**
 * Deletes the picked Library items. Ones no post uses are removed for good (file and all).
 * Ones a post still uses only leave the Library: the post keeps its photo or video.
 */
export async function deleteFromLibrary(formData: FormData) {
  const { org } = await requireWorkspace();
  const admin = createAdminClient();
  const paths = formData.getAll("path").map(String).filter(Boolean).slice(0, 200);
  const show = String(formData.get("show") || "");
  if (paths.length) {
    const { data: rows } = await admin
      .from("media")
      .select("id, storage_path, post_id, posts(deleted_at)")
      .eq("organization_id", org.id)
      .in("storage_path", paths);
    const inUse = new Set(
      (rows ?? [])
        .filter((r) => r.post_id && !(r.posts as { deleted_at?: string | null } | null)?.deleted_at)
        .map((r) => r.storage_path as string),
    );
    const ours = paths.filter((p) => (rows ?? []).some((r) => r.storage_path === p));
    const free = ours.filter((p) => !inUse.has(p));
    const used = ours.filter((p) => inUse.has(p));
    const fail = (what: string, err: { message: string } | null) => {
      if (err) {
        console.error(`[library] ${what}:`, err.message);
        redirect(`/library?failed=1${show === "photos" || show === "videos" ? `&show=${show}` : ""}`);
      }
    };
    if (used.length) {
      const { error } = await admin
        .from("media")
        .update({ hidden_from_library: true })
        .eq("organization_id", org.id)
        .in("storage_path", used);
      fail("hide", error);
    }
    if (free.length) {
      const { error } = await admin
        .from("media")
        .delete()
        .eq("organization_id", org.id)
        .is("post_id", null)
        .in("storage_path", free);
      fail("delete", error);
      // Delete the file only once nothing else (e.g. a post in Recently deleted) points at it.
      const { data: still } = await admin.from("media").select("storage_path").in("storage_path", free);
      const keep = new Set((still ?? []).map((r) => r.storage_path as string));
      const files = free.filter((p) => !keep.has(p));
      if (files.length) await admin.storage.from("media").remove(files);
      // Anything left (only used by a deleted post) just leaves the Library.
      if (keep.size) {
        const { error: hideError } = await admin
          .from("media")
          .update({ hidden_from_library: true })
          .eq("organization_id", org.id)
          .in("storage_path", [...keep]);
        fail("hide", hideError);
      }
    }
    revalidatePath("/library");
    const q = new URLSearchParams({ deleted: String(ours.length) });
    if (show === "photos" || show === "videos") q.set("show", show);
    redirect(`/library?${q.toString()}`);
  }
  redirect("/library");
}
