// Publishes one post to every account it targets and records the outcome.
// Used both for "Post now" and by the scheduled-posting timer.
import "server-only";
import { decrypt } from "@/lib/crypto";
import { MetaError, publishCarousel, publishImage } from "@/lib/meta";
import { LinkedInError, publishLinkedIn } from "@/lib/linkedin";
import { notify, snippet } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublishResult = { username: string; ok: boolean; permalink?: string | null; error?: string };

/** actorId: the person who pressed "Post now" (they already see the result, so they aren't notified). */
export async function publishPost(postId: string, opts: { actorId?: string } = {}): Promise<PublishResult[]> {
  const admin = createAdminClient();
  const { data: post, error } = await admin
    .from("posts")
    .select("id, caption, organization_id")
    .eq("id", postId)
    .single();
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
    .select(
      "id, caption, status, social_accounts(id, platform, external_id, username, access_token_encrypted, token_expires_at, status)",
    )
    .eq("post_id", postId)
    .neq("status", "published");

  const results: PublishResult[] = [];
  for (const v of variants ?? []) {
    const account = (Array.isArray(v.social_accounts) ? v.social_accounts[0] : v.social_accounts) as {
      id: string;
      platform: string;
      token_expires_at: string | null;
      external_id: string;
      username: string | null;
      access_token_encrypted: string;
      status: string;
    } | null;
    const username = account?.username ?? "";
    // How the account is named in messages: "@handle" for Instagram, "Name (LinkedIn)" for LinkedIn.
    const label = account?.platform === "linkedin" ? `${username} (LinkedIn)` : `@${username}`;
    try {
      if (!account) throw new Error("This account is no longer connected.");
      const isLinkedIn = account.platform === "linkedin";
      const name = isLinkedIn ? "LinkedIn" : "Instagram";
      if (account.status === "disconnected") throw new Error(`${name} is disconnected. Reconnect it, then retry.`);
      if (account.token_expires_at && new Date(account.token_expires_at) < new Date())
        throw new Error(`The ${name} login expired. Reconnect it in Settings, then retry.`);
      if (!isLinkedIn && imageUrls.length === 0) throw new Error("Instagram posts need a photo.");
      await admin.from("post_variants").update({ status: "publishing" }).eq("id", v.id);
      const accessToken = decrypt(account.access_token_encrypted);
      const caption = v.caption ?? post.caption;
      let out: { mediaId: string; permalink: string | null };
      if (isLinkedIn) {
        const li = await publishLinkedIn({ accessToken, personId: account.external_id, caption, imageUrls });
        out = { mediaId: li.postUrn, permalink: li.permalink };
      } else {
        const common = { accessToken, igUserId: account.external_id, caption };
        out =
          imageUrls.length > 1
            ? await publishCarousel({ ...common, imageUrls })
            : await publishImage({ ...common, imageUrl: imageUrls[0] });
      }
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
      results.push({ username: label, ok: true, permalink: out.permalink });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Publish failed", err instanceof MetaError || err instanceof LinkedInError ? err.details : err);
      await admin.from("post_variants").update({ status: "failed", error: message }).eq("id", v.id);
      await admin.from("publish_attempts").insert({
        post_variant_id: v.id,
        ok: false,
        error:
          err instanceof MetaError || err instanceof LinkedInError
            ? ((err.details as object) ?? { message })
            : { message },
      });
      results.push({ username: label, ok: false, error: message });
      // Meta error 190 = the login expired or was revoked: the account must be reconnected.
      const code =
        (err instanceof MetaError ? (err.details as { error?: { code?: number } })?.error?.code : undefined) ?? 0;
      const liExpired = err instanceof LinkedInError && err.status === 401;
      if ((code === 190 || liExpired) && account?.id) {
        const { data: changed } = await admin
          .from("social_accounts")
          .update({ status: "disconnected", updated_at: new Date().toISOString() })
          .eq("id", account.id)
          .eq("status", "connected")
          .select("id");
        if (changed?.length)
          await notify(post.organization_id, {
            type: "disconnected",
            title:
              account.platform === "linkedin"
                ? `LinkedIn (${username}) needs reconnecting`
                : `Instagram @${username} needs reconnecting`,
            body: "Its login expired or was removed, so posts to it will fail until an admin reconnects it.",
            link: "/settings",
          });
      }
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

  const done = results.filter((r) => r.ok).map((r) => r.username);
  const failed = results.filter((r) => !r.ok);
  if (results.length > 0) {
    await notify(
      post.organization_id,
      failed.length === 0
        ? { type: "published", title: `Posted to ${done.join(", ")}`, body: snippet(post.caption), link: "/home" }
        : {
            type: "failed",
            title: done.length ? `Posted to ${done.join(", ")}, but not everywhere` : "A post didn't go out",
            body: `${failed.map((f) => `${f.username}: ${f.error}`).join(" · ")} — “${snippet(post.caption, 50)}”`,
            link: "/home",
          },
      { except: opts.actorId ? [opts.actorId] : [] },
    );
  }
  return results;
}
