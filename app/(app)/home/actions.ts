"use server";

import { revalidatePath } from "next/cache";
import { publishPost } from "@/lib/publisher";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";

/** Finds a post in the person's workspace (checked through RLS) or returns null. */
async function ownPost(id: string) {
  const { org } = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("posts")
    .select("id, organization_id, caption, status, deleted_at, format")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  // Reads go through the person's own access; writes through the server, limited to this workspace.
  return data ? { post: data, orgId: org.id, admin: createAdminClient() } : null;
}

const refresh = () => revalidatePath("/home");

/** Cancels a scheduled post that hasn't gone out yet. */
export async function cancelScheduledPost(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found) return;
  const admin = createAdminClient();
  // Part of an event campaign? Put it back to draft so the campaign keeps it.
  const { data: post } = await admin.from("posts").select("event_id").eq("id", found.post.id).maybeSingle();
  if (post?.event_id)
    await admin.from("posts").update({ status: "draft" }).eq("id", found.post.id).eq("status", "scheduled");
  else await admin.from("posts").delete().eq("id", found.post.id).eq("status", "scheduled");
  // Its "also share to Story" companion is cancelled with it.
  await admin.from("posts").delete().eq("parent_post_id", found.post.id).eq("status", "scheduled");
  refresh();
}

/** Hides a post from Recent posts. It stays in Archived for good. */
export async function archivePost(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found) return;
  const at = new Date().toISOString();
  await found.admin
    .from("posts")
    .update({ archived_at: at })
    .eq("organization_id", found.orgId)
    .eq("id", found.post.id);
  await found.admin
    .from("posts")
    .update({ archived_at: at })
    .eq("organization_id", found.orgId)
    .eq("parent_post_id", found.post.id);
  refresh();
}

export async function unarchivePost(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found) return;
  await found.admin
    .from("posts")
    .update({ archived_at: null })
    .eq("organization_id", found.orgId)
    .eq("id", found.post.id);
  await found.admin
    .from("posts")
    .update({ archived_at: null })
    .eq("organization_id", found.orgId)
    .eq("parent_post_id", found.post.id);
  refresh();
}

/** Moves a post to "Recently deleted" (removed for good after 7 days). Doesn't touch Instagram. */
export async function deletePost(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found) return;
  await found.admin
    .from("posts")
    .update({ deleted_at: new Date().toISOString(), deleted_reason: "user" })
    .eq("organization_id", found.orgId)
    .or(`id.eq.${found.post.id},parent_post_id.eq.${found.post.id}`);
  refresh();
}

/** Brings a post back from "Recently deleted". */
export async function restorePost(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found) return;
  await found.admin
    .from("posts")
    .update({ deleted_at: null, deleted_reason: null })
    .eq("organization_id", found.orgId)
    .or(`id.eq.${found.post.id},parent_post_id.eq.${found.post.id}`);
  refresh();
}

/** Removes a post from the app right away instead of waiting 7 days. */
export async function deletePostNow(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found || !found.post.deleted_at) return;
  const admin = createAdminClient();
  const { data: kids } = await admin.from("posts").select("id").eq("parent_post_id", found.post.id);
  const ids = [found.post.id, ...(kids ?? []).map((k) => k.id as string)];
  const { data: media } = await admin.from("media").select("storage_path").in("post_id", ids);
  const paths = (media ?? []).map((m) => m.storage_path as string);
  const { data: shared } = paths.length
    ? await admin
        .from("media")
        .select("storage_path")
        .in("storage_path", paths)
        .or(`post_id.is.null,post_id.not.in.(${ids.join(",")})`)
    : { data: [] };
  const keep = new Set((shared ?? []).map((m) => m.storage_path));
  const toDelete = paths.filter((x) => !keep.has(x));
  if (toDelete.length) await admin.storage.from("media").remove(toDelete);
  await admin.from("media").delete().in("post_id", ids);
  await admin.from("posts").delete().eq("id", found.post.id);
  refresh();
}

/**
 * Republishes a post as a brand-new post (same photos and caption).
 * Instagram can't undelete posts through its API; this is the closest thing.
 */
export async function postAgain(formData: FormData) {
  const found = await ownPost(String(formData.get("post_id") || ""));
  if (!found) return;
  const { user, org } = await requireWorkspace();
  const admin = createAdminClient();
  const [{ data: media }, { data: variants }] = await Promise.all([
    admin.from("media").select("*").eq("post_id", found.post.id).order("position"),
    admin.from("post_variants").select("social_account_id, social_accounts(status)").eq("post_id", found.post.id),
  ]);
  const accounts = (variants ?? [])
    .filter((v) => {
      const a = Array.isArray(v.social_accounts) ? v.social_accounts[0] : v.social_accounts;
      return (
        (a as { status?: string } | null)?.status === "connected" ||
        (a as { status?: string } | null)?.status === "expiring"
      );
    })
    .map((v) => v.social_account_id as string);
  if (accounts.length === 0) return;

  const { data: copy } = await admin
    .from("posts")
    .insert({
      organization_id: org.id,
      created_by: user.id,
      caption: found.post.caption,
      format: found.post.format ?? "feed",
      status: "publishing",
    })
    .select("id")
    .single();
  if (!copy) return;
  if (media?.length)
    await admin.from("media").insert(
      media.map((m) => ({
        organization_id: org.id,
        post_id: copy.id,
        storage_path: m.storage_path,
        public_url: m.public_url,
        mime_type: m.mime_type,
        kind: m.kind ?? "image",
        duration_seconds: m.duration_seconds ?? null,
        width: m.width,
        height: m.height,
        bytes: m.bytes,
        position: m.position,
        created_by: user.id,
      })),
    );
  await admin
    .from("post_variants")
    .insert(accounts.map((id) => ({ post_id: copy.id, social_account_id: id, status: "pending" })));
  await publishPost(copy.id, { actorId: user.id });
  // The old copy has served its purpose.
  await found.admin
    .from("posts")
    .update({ deleted_at: new Date().toISOString(), deleted_reason: "user" })
    .eq("organization_id", found.orgId)
    .or(`id.eq.${found.post.id},parent_post_id.eq.${found.post.id}`);
  refresh();
}
