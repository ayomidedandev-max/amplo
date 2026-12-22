// TikTok: Login Kit (who you are) + Content Posting API (Direct Post).
// Until TikTok audits the app, posts can only be private ("SELF_ONLY") and only sandbox test users can connect.
import { APP_NAME } from "@/lib/brand";
import "server-only";
import { config } from "@/lib/config";

export class TikTokError extends Error {
  /** True when the message is the platform's own text. Never show it as is: see lib/plain-errors.ts. */
  raw = false;
  constructor(
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

// video.publish: post directly. video.upload: send to the person's TikTok drafts, so they can add a sound and post in the app.
export const TIKTOK_SCOPES = "user.info.basic,video.upload,video.publish";
const API = "https://open.tiktokapis.com/v2";

export function buildTikTokLoginUrl(state: string) {
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
  url.searchParams.set("client_key", config.tiktokClientKey);
  url.searchParams.set("scope", TIKTOK_SCOPES);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", config.tiktokRedirectUri);
  url.searchParams.set("state", state);
  return url.toString();
}

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
  open_id: string;
  scope: string;
};

function rawError(message: string, code: string | undefined, body: unknown) {
  const e = new TikTokError(message, code, body);
  e.raw = true;
  return e;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "cache-control": "no-cache" },
    body: new URLSearchParams({
      client_key: config.tiktokClientKey,
      client_secret: config.tiktokClientSecret,
      ...params,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token)
    throw rawError(
      body.error_description || body.error || `TikTok login failed (HTTP ${res.status})`,
      body.error,
      body,
    );
  return body as TokenResponse;
}

export const exchangeTikTokCode = (code: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: config.tiktokRedirectUri });

export const refreshTikTokToken = (refreshToken: string) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

async function api<T>(path: string, accessToken: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json; charset=UTF-8" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string; message?: string } };
  const code = json.error?.code;
  if (!res.ok || (code && code !== "ok")) {
    const friendly: Record<string, string> = {
      access_token_invalid: "TikTok login expired. Reconnect TikTok in Settings.",
      scope_not_authorized: `${APP_NAME} doesn't have permission to post to this TikTok account. Reconnect it and allow posting.`,
      spam_risk_too_many_posts: "TikTok's daily posting limit for this account has been reached. Try again tomorrow.",
      spam_risk_user_banned_from_posting: "TikTok has blocked this account from posting for now.",
      unaudited_client_can_only_post_to_private_accounts: `Until TikTok approves ${APP_NAME}, posts can only go to a private TikTok account. Set the account to private in TikTok, then try again.`,
      url_ownership_unverified: `TikTok couldn't verify the media link. (${APP_NAME}'s website needs to be verified in TikTok's developer settings.)`,
      privacy_level_option_mismatch:
        "That 'who can see this' option isn't available for this TikTok account. Pick another one.",
    };
    const known = friendly[code ?? ""];
    throw known
      ? new TikTokError(known, code, json)
      : rawError(json.error?.message ?? `TikTok returned HTTP ${res.status}`, code, json);
  }
  return json.data as T;
}

export async function getTikTokProfile(accessToken: string) {
  const data = await api<{ user: { open_id: string; display_name?: string; avatar_url?: string } }>(
    "/user/info/?fields=open_id,display_name,avatar_url",
    accessToken,
    undefined,
    "GET",
  );
  return {
    id: data.user.open_id,
    name: data.user.display_name || "TikTok user",
    picture: data.user.avatar_url ?? null,
  };
}

export type CreatorInfo = {
  creator_nickname: string;
  creator_avatar_url?: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
};

/** What this TikTok account allows right now (who can see posts, comments, duet, stitch, max length). */
export const getCreatorInfo = (accessToken: string) =>
  api<CreatorInfo>("/post/publish/creator_info/query/", accessToken, {});

export type TikTokSettings = {
  /** "direct": publish now. "draft": send to the TikTok app's drafts to finish there (e.g. pick a sound). */
  mode?: "direct" | "draft";
  privacy_level: string;
  disable_comment: boolean;
  disable_duet: boolean;
  disable_stitch: boolean;
  /** Photos only: let TikTok add a suggested sound. */
  auto_add_music?: boolean;
};

/** Starts a Direct Post. TikTok downloads the media from the app's (verified) website, then publishes in the background. */
export async function startTikTokPost(opts: {
  accessToken: string;
  caption: string;
  settings: TikTokSettings;
  videoUrl?: string | null;
  imageUrls: string[];
}): Promise<string> {
  const { settings } = opts;
  if (opts.videoUrl) {
    // Videos are uploaded straight to TikTok (FILE_UPLOAD), so TikTok doesn't need to trust a download link.
    const file = await fetch(opts.videoUrl);
    if (!file.ok) throw new TikTokError("Couldn't read the video to send to TikTok.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const size = bytes.length;
    const draft = settings.mode === "draft";
    const data = await api<{ publish_id: string; upload_url: string }>(
      draft ? "/post/publish/inbox/video/init/" : "/post/publish/video/init/",
      opts.accessToken,
      {
        ...(draft
          ? {}
          : {
              post_info: {
                title: opts.caption.slice(0, 2200),
                privacy_level: settings.privacy_level,
                disable_comment: settings.disable_comment,
                disable_duet: settings.disable_duet,
                disable_stitch: settings.disable_stitch,
                video_cover_timestamp_ms: 1000,
              },
            }),
        // the app's videos are at most 50 MB, so one chunk (TikTok allows up to 64 MB per chunk).
        source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: size, total_chunk_count: 1 },
      },
    );
    const put = await fetch(data.upload_url, {
      method: "PUT",
      headers: {
        "content-type": opts.videoUrl.endsWith(".mov") ? "video/quicktime" : "video/mp4",
        "content-length": String(size),
        "content-range": `bytes 0-${size - 1}/${size}`,
      },
      body: bytes,
    });
    if (!put.ok) throw new TikTokError(`TikTok didn't accept the video upload (HTTP ${put.status}).`);
    return data.publish_id;
  }
  if (opts.imageUrls.length === 0) throw new TikTokError("TikTok posts need a video or at least one photo.");
  const [firstLine, ...rest] = opts.caption.split("\n");
  const draft = settings.mode === "draft";
  const data = await api<{ publish_id: string }>("/post/publish/content/init/", opts.accessToken, {
    post_info: {
      title: firstLine.slice(0, 90),
      description: (rest.join("\n").trim() || opts.caption).slice(0, 4000),
      ...(draft
        ? {}
        : {
            privacy_level: settings.privacy_level,
            disable_comment: settings.disable_comment,
            auto_add_music: settings.auto_add_music ?? false,
          }),
    },
    source_info: { source: "PULL_FROM_URL", photo_cover_index: 0, photo_images: opts.imageUrls.slice(0, 35) },
    post_mode: draft ? "MEDIA_UPLOAD" : "DIRECT_POST",
    media_type: "PHOTO",
  });
  return data.publish_id;
}

/** PROCESSING_UPLOAD / PROCESSING_DOWNLOAD / SEND_TO_USER_INBOX / PUBLISH_COMPLETE / FAILED */
export async function getTikTokPostStatus(accessToken: string, publishId: string) {
  return api<{ status: string; fail_reason?: string; publicaly_available_post_id?: (string | number)[] }>(
    "/post/publish/status/fetch/",
    accessToken,
    { publish_id: publishId },
  );
}
