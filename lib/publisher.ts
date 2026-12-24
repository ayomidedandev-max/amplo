// Publishes one post to every account it targets and records the outcome.
// Used both for "Post now" and by the scheduled-posting timer.
// Instagram videos (Reels / video Stories) take minutes to process: they wait as "processing"
// and the timer finishes them with finishProcessing().
import { PLATFORM_NAME, accountHandle, accountLabel } from "@/lib/platforms";
import "server-only";
import { decrypt } from "@/lib/crypto";
import { getPageVideo, publishToPage, startPageVideo } from "@/lib/facebook";
import { publishProblem } from "@/lib/plain-errors";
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
  variantId?: string;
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

type PostContext = {
  post: {
    id: string;
    caption: string;
    organization_id: string;
    format: string | null;
    collaborators: string[] | null;
    user_tags: string[] | null;
    tiktok_settings: TikTokSettings | null;
  };
  video?: string;
  imageUrls: string[];
  format: string;
  tagging: { collaborators: string[]; tags: string[] };
};

async function loadContext(postId: string): Promise<PostContext> {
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
  return {
    post: post as PostContext["post"],
    video: (media ?? []).find((m) => m.kind === "video")?.public_url as string | undefined,
    imageUrls: (media ?? []).filter((m) => m.kind !== "video").map((m) => m.public_url as string),
    format: (post.format as string) ?? "feed",
    tagging: { collaborators: (post.collaborators as string[]) ?? [], tags: (post.user_tags as string[]) ?? [] },
  };
}

const VARIANT_COLS =
  "id, post_id, caption, status, error, permalink, social_accounts(id, platform, external_id, username, access_token_encrypted, token_expires_at, status)";

/** actorId: the person who pressed "Post now" (they already see the result, so they aren't notified). */
export async function publishPost(postId: string, opts: { actorId?: string } = {}): Promise<PublishResult[]> {
  const ctx = await loadContext(postId);
  const { data: variants } = await createAdminClient()
    .from("post_variants")
    .select("id")
    .eq("post_id", postId)
    .in("status", ["pending", "failed"]);
  const results: PublishResult[] = [];
  for (const v of variants ?? []) results.push(await publishVariant(v.id, ctx));
  await settlePost(postId, opts.actorId, results);
  return results;
}

/**
 * Publishes the post to ONE account. Claims the variant first, so the "Post now" screen and the timer
 * can never post the same thing twice. Returns the outcome for that account.
 */
export async function publishVariant(variantId: string, ctxIn?: PostContext): Promise<PublishResult> {
  const admin = createAdminClient();
  const { data: claimed } = await admin
    .from("post_variants")
    .update({ status: "publishing" })
    .eq("id", variantId)
    .in("status", ["pending", "failed"])
    .select(VARIANT_COLS);
  const v = claimed?.[0];
  if (!v) return variantState(variantId); // someone else is on it, or it's already done
  const account = one(v.social_accounts) as Account | null;
  const name = label(account);
  const ctx = ctxIn ?? (await loadContext(v.post_id));
  const { post, video, imageUrls, format, tagging } = ctx;
  try {
    if (!account) throw new Error("This account is no longer connected.");
    const isLinkedIn = account.platform === "linkedin";
    const isFacebook = account.platform === "facebook";
    const platform = PLATFORM_NAME[account.platform] ?? "The account";
    if (account.status === "disconnected" || account.status === "removed")
      throw new Error(`${platform} is disconnected. Reconnect it, then retry.`);
    if (account.platform !== "tiktok" && account.token_expires_at && new Date(account.token_expires_at) < new Date())
      throw new Error(`The ${platform} login expired. Reconnect it in Settings, then retry.`);
    if (!isLinkedIn && !isFacebook && !video && imageUrls.length === 0)
      throw new Error(`${platform} posts need a photo or video.`);
    const caption = v.caption ?? post.caption;

    const processing = async (containerId: string) => {
      await admin
        .from("post_variants")
        .update({
          status: "processing",
          external_container_id: containerId,
          processing_started_at: new Date().toISOString(),
          error: null,
        })
        .eq("id", v.id);
      return { username: name, ok: true, processing: true, variantId: v.id } satisfies PublishResult;
    };

    if (account.platform === "tiktok") {
      // TikTok publishes in the background; the timer (or the Post now screen) checks back.
      const settings = post.tiktok_settings;
      if (!settings || (settings.mode !== "draft" && !settings.privacy_level))
        throw new Error("Choose who can see this TikTok post (edit the post), then retry.");
      const publishId = await startTikTokPost({
        accessToken: await tiktokAccessToken(account),
        caption,
        settings,
        videoUrl: video ?? null,
        imageUrls: imageUrls.map(viaStack),
      });
      return await processing(publishId);
    }

    const accessToken = decrypt(account.access_token_encrypted);
    if (isFacebook) {
      const page = { accessToken, pageId: account.external_id, caption };
      // Facebook fetches and processes a video by itself; the timer (or the Post now screen) checks back.
      if (video) return await processing(await startPageVideo({ ...page, videoUrl: video }));
      const fb = await publishToPage({ ...page, imageUrls });
      await markPublished(v.id, fb);
      return { username: name, ok: true, permalink: fb.permalink, variantId: v.id };
    }
    // A mistyped or private username makes Instagram refuse the post. Say so plainly, so it can be fixed and retried.
    const hasTags = tagging.tags.length > 0 || tagging.collaborators.length > 0;
    const withTagFallback = async <T>(run: (t: typeof tagging) => Promise<T>): Promise<T> => {
      try {
        return await run(tagging);
      } catch (e) {
        if (hasTags && e instanceof MetaError && /user|tag|collaborat|username/i.test(e.message))
          throw new Error(
            "Instagram couldn't tag one of the usernames. Check the spelling in Tag people or Collaborators, then try again.",
          );
        throw e;
      }
    };
    if (!isLinkedIn && video) {
      // Instagram processes videos for a while; come back for it when it's ready.
      return await processing(
        await withTagFallback((t) =>
          createVideoContainer({
            accessToken,
            igUserId: account.external_id,
            videoUrl: video,
            caption,
            as: format === "story" ? "STORIES" : "REELS",
            tagging: t,
          }),
        ),
      );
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
        const frame = await withTagFallback((t) =>
          publishStoryImage({
            accessToken,
            igUserId: account.external_id,
            imageUrl,
            tags: i === 0 ? t.tags : [],
          }),
        );
        if (i === 0) out = frame;
      }
    } else {
      out = await withTagFallback((t) => {
        const common = { accessToken, igUserId: account.external_id, caption, tagging: t };
        return imageUrls.length > 1
          ? publishCarousel({ ...common, imageUrls })
          : publishImage({ ...common, imageUrl: imageUrls[0] });
      });
    }
    await markPublished(v.id, out);
    return { username: name, ok: true, permalink: out.permalink, variantId: v.id };
  } catch (err) {
    const message = await recordFailure(v.id, err, account, post.organization_id);
    return { username: name, ok: false, error: message, variantId: v.id };
  }
}

/** Where one account's copy of a post stands right now. */
export async function variantState(variantId: string): Promise<PublishResult> {
  const { data: v } = await createAdminClient()
    .from("post_variants")
    .select("id, status, error, permalink, social_accounts(platform, username)")
    .eq("id", variantId)
    .maybeSingle();
  const name = label(one(v?.social_accounts ?? null) as Pick<Account, "platform" | "username"> | null);
  if (!v) return { username: name, ok: false, error: "Not found", variantId };
  if (v.status === "published") return { username: name, ok: true, permalink: v.permalink, variantId };
  if (v.status === "failed") return { username: name, ok: false, error: v.error ?? "Failed", variantId };
  return { username: name, ok: true, processing: true, variantId };
}

/** Called by the Post now screen once every account is done: sets the post's status and tells the team. */
export async function finishPost(postId: string, actorId?: string) {
  await settlePost(postId, actorId);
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
  const message = publishProblem(account?.platform ?? "", err);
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
  const { data: post } = await admin.from("posts").select("caption, organization_id, status").eq("id", postId).single();
  // Already settled (e.g. the timer finished it while the Post now screen was open): don't notify twice.
  if (post && ["published", "failed", "partially_published"].includes(post.status as string)) return;
  const { data: all } = await admin
    .from("post_variants")
    .select("status, error, social_accounts(platform, username)")
    .eq("post_id", postId);
  const now = new Date().toISOString();
  if ((all ?? []).some((x) => ["processing", "publishing", "pending"].includes(x.status as string))) {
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
      ? {
          type: "published",
          title: `It's live on ${done.join(", ")}`,
          body: `${snippet(post.caption)} Tap to share it to WhatsApp.`,
          link: `/share/${postId}`,
        }
      : {
          type: "failed",
          title: done.length ? `Live on ${done.join(", ")}, but not everywhere` : "A post didn't make it out",
          body: `${failed.map((f) => `${f.name}: ${f.error ?? "failed"}`).join(" · ")} — “${snippet(post.caption, 50)}”`,
          link: "/home",
        },
    { except: actorId ? [actorId] : [] },
  );
}

/** Timer job: publishes Instagram videos that have finished processing (and gives up on stuck ones). */
const WAITING_COLS =
  "id, post_id, external_container_id, processing_started_at, social_accounts(id, platform, external_id, username, access_token_encrypted, token_expires_at, status), posts(organization_id)";

type Waiting = {
  id: string;
  post_id: string;
  external_container_id: string | null;
  processing_started_at: string | null;
  social_accounts: unknown;
  posts: unknown;
};

/** Checks one processing copy. Returns true when it has finished (published or failed). */
async function checkOne(v: Waiting): Promise<boolean> {
  const admin = createAdminClient();
  const account = one(v.social_accounts as Account | Account[] | null);
  const orgId = one(v.posts as { organization_id: string } | null)?.organization_id ?? "";
  const tooLong = Date.now() - new Date(v.processing_started_at ?? 0).getTime() > PROCESSING_LIMIT_MS;
  try {
    if (!account || !v.external_container_id) throw new Error("This account is no longer connected.");
    if (account.platform === "tiktok") {
      const st = await getTikTokPostStatus(await tiktokAccessToken(account), v.external_container_id);
      if (st.status === "PUBLISH_COMPLETE" || st.status === "SEND_TO_USER_INBOX") {
        const id = st.publicaly_available_post_id?.[0];
        // TikTok doesn't give a link without extra permissions; the post is in the TikTok app.
        await markPublished(v.id, { mediaId: String(id ?? v.external_container_id), permalink: null });
        return true;
      }
      if (st.status === "FAILED")
        throw new TikTokError(
          "TikTok couldn't publish this. Check the video or photos, then try again.",
          st.fail_reason,
          st,
        );
      if (tooLong) throw new TikTokError("TikTok took more than 30 minutes. Check the TikTok app, then try again.");
    } else if (account.platform === "facebook") {
      const video = await getPageVideo(v.external_container_id, decrypt(account.access_token_encrypted));
      if (video.state === "ready") {
        await markPublished(v.id, { mediaId: v.external_container_id, permalink: video.permalink });
        return true;
      }
      if (video.state === "error")
        throw new MetaError("Facebook couldn't process the video. Check it's an MP4 or MOV, then try again.", video);
      if (tooLong)
        throw new MetaError(
          "Facebook took more than 30 minutes. Check your Page before trying again, in case it's there.",
        );
    } else {
      const token = decrypt(account.access_token_encrypted);
      const status = await getContainerStatus(v.external_container_id, token);
      if (status.status_code === "FINISHED") {
        // Claim it, so the timer and the Post now screen can't both publish it.
        const { data: mine } = await admin
          .from("post_variants")
          .update({ status: "publishing" })
          .eq("id", v.id)
          .eq("status", "processing")
          .select("id");
        if (!mine?.length) return true;
        await markPublished(v.id, await publishContainer(account.external_id, v.external_container_id, token));
        return true;
      }
      if (status.status_code === "ERROR" || status.status_code === "EXPIRED")
        throw new MetaError("Instagram couldn't process the video. Use an MP4 or MOV, then try again.", status);
      if (tooLong) throw new MetaError("Instagram took more than 30 minutes to process the video. Try again.");
    }
    // Still working: keep the post marked as fresh so it isn't treated as stuck.
    await admin.from("posts").update({ updated_at: new Date().toISOString() }).eq("id", v.post_id);
    return false;
  } catch (err) {
    await recordFailure(v.id, err, account, orgId);
    return true;
  }
}

/** The Post now screen asks about one account that's still processing. */
export async function pollVariant(variantId: string): Promise<PublishResult> {
  const { data: v } = await createAdminClient()
    .from("post_variants")
    .select(WAITING_COLS)
    .eq("id", variantId)
    .eq("status", "processing")
    .maybeSingle();
  if (v) await checkOne(v as Waiting);
  return variantState(variantId);
}

/** Timer job: publishes videos that have finished processing (and gives up on stuck ones). */
export async function finishProcessing(limit = 10) {
  const { data: waiting } = await createAdminClient()
    .from("post_variants")
    .select(WAITING_COLS)
    .eq("status", "processing")
    .order("processing_started_at")
    .limit(limit);
  const done = new Set<string>();
  for (const v of (waiting ?? []) as Waiting[]) if (await checkOne(v)) done.add(v.post_id);
  for (const postId of done) await settlePost(postId);
  return { checked: waiting?.length ?? 0 };
}
