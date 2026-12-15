// Publishes one post to every account it targets and records the outcome.
// Used both for "Post now" and by the scheduled-posting timer.
// Instagram videos (Reels / video Stories) take minutes to process: they wait as "processing"
// and the timer finishes them with finishProcessing().
import { PLATFORM_NAME, accountHandle, accountLabel } from "@/lib/platforms";
import "server-only";
import { decrypt } from "@/lib/crypto";
import { LinkedInError, publishLinkedIn } from "@/lib/linkedin";
import {
  MetaError,
  createVideoContainer,
  getContainerStatus,
  publishCarousel,
  publishContainer,
  publishImage,
  publishStoryImage,
} from "@/lib/meta";
import { getTikTokPostStatus, startTikTokPost, TikTokError, type TikTokSettings } from "@/lib/tiktok";
import { tiktokAccessToken } from "@/lib/tiktok-token";
import { viaStack } from "@/lib/media-url";
import { notify, snippet } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublishResult = {
  username: string;
  ok: boolean;
  permalink?: string | null;
  error?: string;
  processing?: boolean;
};

type Account = {
  id: string;
  platform: string;
  token_expires_at: string | null;
  external_id: string;
  username: string | null;
  access_token_encrypted: string;
  status: string;
};

const PROCESSING_LIMIT_MS = 30 * 60 * 1000;
const label = (a: Pick<Account, "platform" | "username"> | null) =>
  accountLabel(a?.platform ?? "", a?.username ?? null);
const one = <T>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

/** actorId: the person who pressed "Post now" (they already see the result, so they aren't notified). */
export async function publishPost(postId: string, opts: { actorId?: string } = {}): Promise<PublishResult[]> {
  const admin = createAdminClient();
  const { data: post, error } = await admin
    .from("posts")
    .select("id, caption, organization_id, format, collaborators, user_tags, tiktok_settings")
    .eq("id", postId)
    .single();
  if (error || !post) throw new Error(error?.message ?? "Post not found");

  const { data: media } = await admin
    .from("media")
    .select("public_url, kind")
    .eq("post_id", postId)
    .order("position")
    .order("created_at")
    .limit(10);
  const video = (media ?? []).find((m) => m.kind === "video")?.public_url as string | undefined;
  const imageUrls = (media ?? []).filter((m) => m.kind !== "video").map((m) => m.public_url as string);
  const format = (post.format as string) ?? "feed";
  const tagging = { collaborators: (post.collaborators as string[]) ?? [], tags: (post.user_tags as string[]) ?? [] };

  const { data: variants } = await admin
    .from("post_variants")
    .select(
      "id, caption, status, social_accounts(id, platform, external_id, username, access_token_encrypted, token_expires_at, status)",
    )
    .eq("post_id", postId)
    .in("status", ["pending", "publishing", "failed"]);

  const results: PublishResult[] = [];
  for (const v of variants ?? []) {
    const account = one(v.social_accounts) as Account | null;
    const name = label(account);
    try {
      if (!account) throw new Error("This account is no longer connected.");
      const isLinkedIn = account.platform === "linkedin";
      const platform = PLATFORM_NAME[account.platform] ?? "The account";
      if (account.status === "disconnected") throw new Error(`${platform} is disconnected. Reconnect it, then retry.`);
      if (account.platform !== "tiktok" && account.token_expires_at && new Date(account.token_expires_at) < new Date())
        throw new Error(`The ${platform} login expired. Reconnect it in Settings, then retry.`);
      if (!isLinkedIn && !video && imageUrls.length === 0)
        throw new Error(`${PLATFORM_NAME[account.platform] ?? "This platform"} posts need a photo or video.`);
      await admin.from("post_variants").update({ status: "publishing" }).eq("id", v.id);
      const caption = v.caption ?? post.caption;

      if (account.platform === "tiktok") {
        // TikTok downloads the media from Stack's own address, then publishes in the background.
        const settings = post.tiktok_settings as TikTokSettings | null;
        if (!settings?.privacy_level)
          throw new Error("Choose who can see this TikTok post (edit the post), then retry.");
        const publishId = await startTikTokPost({
          accessToken: await tiktokAccessToken(account),
          caption,
          settings,
          videoUrl: video ?? null,
          imageUrls: imageUrls.map(viaStack),
        });
        await admin
          .from("post_variants")
          .update({
            status: "processing",
            external_container_id: publishId,
            processing_started_at: new Date().toISOString(),
            error: null,
          })
          .eq("id", v.id);
        results.push({ username: name, ok: true, processing: true });
        continue;
      }

      const accessToken = decrypt(account.access_token_encrypted);

      if (!isLinkedIn && video) {
        // Hand the video to Instagram and come back for it when it's processed.
        const containerId = await createVideoContainer({
          accessToken,
          igUserId: account.external_id,
          videoUrl: video,
          caption,
          as: format === "story" ? "STORIES" : "REELS",
          tagging,
        });
        await admin
          .from("post_variants")
          .update({
            status: "processing",
            external_container_id: containerId,
            processing_started_at: new Date().toISOString(),
            error: null,
          })
          .eq("id", v.id);
        results.push({ username: name, ok: true, processing: true });
        continue;
      }

      let out: { mediaId: string; permalink: string | null };
      if (isLinkedIn) {
        const li = await publishLinkedIn({
          accessToken,
          personId: account.external_id,
          caption,
          imageUrls,
          videoUrl: video ?? null,
        });
        out = { mediaId: li.postUrn, permalink: li.permalink };
      } else if (format === "story") {
        // Several photos become several Story frames, in order.
        out = { mediaId: "", permalink: null };
        for (const [i, imageUrl] of imageUrls.entries()) {
          const frame = await publishStoryImage({
            accessToken,
            igUserId: account.external_id,
            imageUrl,
            tags: i === 0 ? tagging.tags : [],
          });
          if (i === 0) out = frame;
        }
      } else {
        const common = { accessToken, igUserId: account.external_id, caption, tagging };
        out =
          imageUrls.length > 1
            ? await publishCarousel({ ...common, imageUrls })
            : await publishImage({ ...common, imageUrl: imageUrls[0] });
      }
      await markPublished(v.id, out);
      results.push({ username: name, ok: true, permalink: out.permalink });
    } catch (err) {
      const message = await recordFailure(v.id, err, account, post.organization_id);
      results.push({ username: name, ok: false, error: message });
    }
  }

  await settlePost(postId, opts.actorId, results);
  return results;
}

async function markPublished(variantId: string, out: { mediaId: string; permalink: string | null }) {
  const admin = createAdminClient();
  await admin
    .from("post_variants")
    .update({
      status: "published",
      external_media_id: out.mediaId,
      permalink: out.permalink,
      error: null,
      published_at: new Date().toISOString(),
    })
    .eq("id", variantId);
  await admin.from("publish_attempts").insert({ post_variant_id: variantId, ok: true });
}

/** Saves the failure, and flags the account if its login is dead. Returns the message to show. */
async function recordFailure(variantId: string, err: unknown, account: Account | null, organizationId: string) {
  const admin = createAdminClient();
  const message = err instanceof Error ? err.message : "Unknown error";
  const known = err instanceof MetaError || err instanceof LinkedInError || err instanceof TikTokError;
  console.error("Publish failed", known ? (err as { details?: unknown }).details : err);
  await admin.from("post_variants").update({ status: "failed", error: message }).eq("id", variantId);
  await admin.from("publish_attempts").insert({
    post_variant_id: variantId,
    ok: false,
    error: known ? (((err as { details?: unknown }).details as object) ?? { message }) : { message },
  });
  // Meta error 190 / LinkedIn 401 = the login expired or was revoked: the account must be reconnected.
  const code = (err instanceof MetaError ? (err.details as { error?: { code?: number } })?.error?.code : 0) ?? 0;
  const liExpired = err instanceof LinkedInError && err.status === 401;
  const ttExpired = err instanceof TikTokError && (err.code === "access_token_invalid" || err.code === "invalid_grant");
  if ((code === 190 || liExpired || ttExpired) && account?.id) {
    const { data: changed } = await admin
      .from("social_accounts")
      .update({ status: "disconnected", updated_at: new Date().toISOString() })
      .eq("id", account.id)
      .in("status", ["connected", "expiring"])
      .select("id");
    if (changed?.length)
      await notify(organizationId, {
        type: "disconnected",
        title: `${PLATFORM_NAME[account.platform] ?? "Account"} ${accountHandle(account.platform, account.username)} needs reconnecting`,
        body: "Its login expired or was removed, so posts to it will fail until an admin reconnects it.",
        link: "/settings",
      });
  }
  return message;
}

/**
 * Works out the post's overall status from its variants. While any video is still processing the post stays
 * "publishing" (and nobody is notified yet). Once everything has settled, the team gets one notification.
 */
async function settlePost(postId: string, actorId?: string, justNow: PublishResult[] = []) {
  const admin = createAdminClient();
  const { data: post } = await admin.from("posts").select("caption, organization_id").eq("id", postId).single();
  const { data: all } = await admin
    .from("post_variants")
    .select("status, error, social_accounts(platform, username)")
    .eq("post_id", postId);
  const now = new Date().toISOString();
  if ((all ?? []).some((x) => x.status === "processing")) {
    await admin.from("posts").update({ status: "publishing", updated_at: now }).eq("id", postId);
    return;
  }
  const total = all?.length ?? 0;
  const ok = all?.filter((x) => x.status === "published").length ?? 0;
  const status = total > 0 && ok === total ? "published" : ok === 0 ? "failed" : "partially_published";
  await admin
    .from("posts")
    .update({ status, published_at: ok ? now : null, updated_at: now })
    .eq("id", postId);
  if (!post || (justNow.length === 0 && !actorId && total === 0)) return;

  // Notify about every account (the ones done earlier, e.g. LinkedIn while an Instagram video processed, too).
  const named = (all ?? []).map((x) => ({
    name: label(one(x.social_accounts) as Pick<Account, "platform" | "username"> | null),
    ok: x.status === "published",
    error: x.error as string | null,
  }));
  const done = named.filter((n) => n.ok).map((n) => n.name);
  const failed = named.filter((n) => !n.ok);
  await notify(
    post.organization_id,
    failed.length === 0
      ? { type: "published", title: `Posted to ${done.join(", ")}`, body: snippet(post.caption), link: "/home" }
      : {
          type: "failed",
          title: done.length ? `Posted to ${done.join(", ")}, but not everywhere` : "A post didn't go out",
          body: `${failed.map((f) => `${f.name}: ${f.error ?? "failed"}`).join(" · ")} — “${snippet(post.caption, 50)}”`,
          link: "/home",
        },
    { except: actorId ? [actorId] : [] },
  );
}

/** Timer job: publishes Instagram videos that have finished processing (and gives up on stuck ones). */
export async function finishProcessing(limit = 10) {
  const admin = createAdminClient();
  const { data: waiting } = await admin
    .from("post_variants")
    .select(
      "id, post_id, external_container_id, processing_started_at, social_accounts(id, platform, external_id, username, access_token_encrypted, token_expires_at, status), posts(organization_id)",
    )
    .eq("status", "processing")
    .order("processing_started_at")
    .limit(limit);
  const touched = new Set<string>();
  for (const v of waiting ?? []) {
    const account = one(v.social_accounts) as Account | null;
    const orgId = (one(v.posts) as { organization_id: string } | null)?.organization_id ?? "";
    touched.add(v.post_id);
    try {
      if (!account || !v.external_container_id) throw new Error("This account is no longer connected.");
      if (account.platform === "tiktok") {
        const st = await getTikTokPostStatus(await tiktokAccessToken(account), v.external_container_id);
        if (st.status === "PUBLISH_COMPLETE" || st.status === "SEND_TO_USER_INBOX") {
          const id = st.publicaly_available_post_id?.[0];
          await markPublished(v.id, {
            mediaId: String(id ?? v.external_container_id),
            permalink: null, // TikTok doesn't give a link without extra permissions; it's in the TikTok app.
          });
        } else if (st.status === "FAILED") {
          throw new TikTokError(
            `TikTok couldn't publish it${st.fail_reason ? ` (${st.fail_reason})` : ""}.`,
            st.fail_reason,
            st,
          );
        } else if (Date.now() - new Date(v.processing_started_at ?? 0).getTime() > PROCESSING_LIMIT_MS) {
          throw new TikTokError(
            "TikTok took more than 30 minutes to publish the post. Check the TikTok app, then try again.",
          );
        } else {
          await admin.from("posts").update({ updated_at: new Date().toISOString() }).eq("id", v.post_id);
          touched.delete(v.post_id);
        }
        continue;
      }
      const token = decrypt(account.access_token_encrypted);
      const status = await getContainerStatus(v.external_container_id, token);
      if (status.status_code === "FINISHED") {
        await markPublished(v.id, await publishContainer(account.external_id, v.external_container_id, token));
      } else if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
        throw new MetaError(
          `Instagram couldn't process the video${status.status ? ` (${status.status})` : ""}. Check it's an MP4 or MOV with sound in AAC, then try again.`,
          status,
        );
      } else if (Date.now() - new Date(v.processing_started_at ?? 0).getTime() > PROCESSING_LIMIT_MS) {
        throw new MetaError("Instagram took more than 30 minutes to process the video. Try again.");
      } else {
        // Still working: keep the post marked as fresh so it isn't treated as stuck.
        await admin.from("posts").update({ updated_at: new Date().toISOString() }).eq("id", v.post_id);
        touched.delete(v.post_id);
      }
    } catch (err) {
      await recordFailure(v.id, err, account, orgId);
    }
  }
  for (const postId of touched) await settlePost(postId);
  return { checked: waiting?.length ?? 0 };
}
