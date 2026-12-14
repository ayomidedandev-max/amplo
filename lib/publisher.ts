// Publishes one post to every account it targets and records the outcome.
// Used both for "Post now" and by the scheduled-posting timer.
import "server-only";
import { decrypt } from "@/lib/crypto";
import { MetaError, publishCarousel, publishImage } from "@/lib/meta";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublishResult = { username: string; ok: boolean; permalink?: string | null; error?: string };

export async function publishPost(postId: string): Promise<PublishResult[]> {
  const admin = createAdminClient();
  const { data: post, error } = await admin.from("posts").select("id, caption").eq("id", postId).single();
  if (error || !post) throw new Error(error?.message ?? "Post not found");

  const { data: media } = await admin
    .from("media")
    .select("public_url")
    .eq("post_id", postId)
    .order("position")
    .order("created_at")
    .limit(10);
  const imageUrls = (media ?? []).map((m) => m.public_url as string);

  const { data: variants } = await admin
    .from("post_variants")
    .select("id, caption, status, social_accounts(id, external_id, username, access_token_encrypted, status)")
    .eq("post_id", postId)
    .neq("status", "published");

  const results: PublishResult[] = [];
  for (const v of variants ?? []) {
    const account = (Array.isArray(v.social_accounts) ? v.social_accounts[0] : v.social_accounts) as {
      external_id: string;
      username: string | null;
      access_token_encrypted: string;
      status: string;
    } | null;
    const username = account?.username ?? "";
    try {
      if (!account) throw new Error("This account is no longer connected.");
      if (account.status === "disconnected") throw new Error("Instagram is disconnected. Reconnect it, then retry.");
      if (imageUrls.length === 0) throw new Error("This post has no photo.");
      await admin.from("post_variants").update({ status: "publishing" }).eq("id", v.id);
      const common = {
        accessToken: decrypt(account.access_token_encrypted),
        igUserId: account.external_id,
        caption: v.caption ?? post.caption,
      };
      const out =
        imageUrls.length > 1
          ? await publishCarousel({ ...common, imageUrls })
          : await publishImage({ ...common, imageUrl: imageUrls[0] });
      await admin
        .from("post_variants")
        .update({
          status: "published",
          external_media_id: out.mediaId,
          permalink: out.permalink,
          error: null,
          published_at: new Date().toISOString(),
        })
        .eq("id", v.id);
      await admin.from("publish_attempts").insert({ post_variant_id: v.id, ok: true });
      results.push({ username, ok: true, permalink: out.permalink });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Publish failed", err instanceof MetaError ? err.details : err);
      await admin.from("post_variants").update({ status: "failed", error: message }).eq("id", v.id);
      await admin.from("publish_attempts").insert({
        post_variant_id: v.id,
        ok: false,
        error: err instanceof MetaError ? ((err.details as object) ?? { message }) : { message },
      });
      results.push({ username, ok: false, error: message });
    }
  }

  // Overall status from every variant (including ones published earlier).
  const { data: all } = await admin.from("post_variants").select("status").eq("post_id", postId);
  const total = all?.length ?? 0;
  const ok = all?.filter((x) => x.status === "published").length ?? 0;
  const status = total > 0 && ok === total ? "published" : ok === 0 ? "failed" : "partially_published";
  await admin
    .from("posts")
    .update({ status, published_at: ok ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq("id", postId);

  return results;
}
