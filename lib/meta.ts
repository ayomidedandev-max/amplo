// Everything that talks to Meta's Graph API lives here.
// Flow: Instagram API with Unified Login → token exchange → publish an image.

import { config } from "./config";

export type InstagramAccount = { id: string; username: string; profile_picture_url?: string };

export class MetaError extends Error {
  /** True when the message is the platform's own text. Never show it as is: see lib/plain-errors.ts. */
  raw = false;
  constructor(
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

function graphUrl(path: string): string {
  return `https://graph.facebook.com/${config.graphVersion}/${path.replace(/^\//, "")}`;
}

export async function graphGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(graphUrl(path));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { cache: "no-store" });
  return handle<T>(res);
}

export async function graphPost<T>(path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(graphUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  return handle<T>(res);
}

async function handle<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body && typeof body === "object" && "error" in body)) {
    const err = (body as { error?: { message?: string } }).error;
    const e = new MetaError(err?.message || `Meta returned HTTP ${res.status}`, body);
    e.raw = true;
    throw e;
  }
  return body as T;
}

/** The URL of Meta's login popup, built from the configuration made in the App Dashboard. */
export function buildLoginUrl(state: string): string {
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.searchParams.set("client_id", config.metaAppId);
  url.searchParams.set("config_id", config.metaConfigId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  // Always show both "Continue with Instagram" and "Continue with Facebook",
  // even if the browser is already logged in to Facebook.
  url.searchParams.set("prompt", "login");
  return url.toString();
}

/** Swaps the one-time code from the login redirect for an access token. Server-side only. */
export async function exchangeCode(code: string): Promise<{ accessToken: string; expiresAt: number | null }> {
  const data = await graphGet<{ access_token: string; expires_in?: number }>("oauth/access_token", {
    client_id: config.metaAppId,
    client_secret: config.metaAppSecret,
    redirect_uri: config.redirectUri,
    code,
  });
  return {
    accessToken: data.access_token,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : null,
  };
}

/** The Instagram professional accounts the person allowed the app to use. */
export async function getInstagramAccounts(accessToken: string): Promise<InstagramAccount[]> {
  const data = await graphGet<{ data: InstagramAccount[] }>("me/assigned_instagram_accounts", {
    fields: "id,username,profile_picture_url",
    access_token: accessToken,
  });
  return data.data ?? [];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits until Instagram has finished processing a container (images usually take seconds). */
async function waitUntilReady(containerId: string, accessToken: string, timeoutMs = 40000) {
  const started = Date.now();
  for (;;) {
    const status = await graphGet<{ status_code?: string }>(containerId, {
      fields: "status_code",
      access_token: accessToken,
    });
    if (status.status_code === "FINISHED") return;
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new MetaError("Instagram couldn't process the photo or video. Try a different file.", status);
    }
    if (Date.now() - started > timeoutMs)
      throw new MetaError("Instagram took too long to process the media. Try again.");
    await sleep(2000);
  }
}

export async function publishContainer(igUserId: string, containerId: string, accessToken: string) {
  const published = await graphPost<{ id: string }>(`${igUserId}/media_publish`, {
    creation_id: containerId,
    access_token: accessToken,
  });
  let permalink: string | null = null;
  try {
    const media = await graphGet<{ permalink?: string }>(published.id, {
      fields: "permalink",
      access_token: accessToken,
    });
    permalink = media.permalink ?? null;
  } catch {
    // The post is live even if we can't fetch its link.
  }
  return { mediaId: published.id, permalink };
}

/** Publishes a single image post: create container → wait → publish. */
export async function publishImage(opts: {
  accessToken: string;
  igUserId: string;
  imageUrl: string;
  caption: string;
  tagging?: Tagging;
}): Promise<{ mediaId: string; permalink: string | null }> {
  const { accessToken, igUserId, imageUrl, caption, tagging } = opts;
  const container = await graphPost<{ id: string }>(`${igUserId}/media`, {
    image_url: imageUrl,
    caption,
    ...photoTags(tagging?.tags),
    ...collab(tagging?.collaborators),
    access_token: accessToken,
  });
  await waitUntilReady(container.id, accessToken);
  return publishContainer(igUserId, container.id, accessToken);
}

/** Current profile name and picture of a connected Instagram account. */
export async function getInstagramProfile(igUserId: string, accessToken: string) {
  return graphGet<{ username?: string; profile_picture_url?: string }>(igUserId, {
    fields: "username,profile_picture_url",
    access_token: accessToken,
  });
}

export type Tagging = { collaborators?: string[]; tags?: string[] };

/** Instagram wants photo tags placed on the picture: spread them down the middle so they don't overlap. */
function photoTags(tags: string[] = []): Record<string, string> {
  if (!tags.length) return {};
  return {
    user_tags: JSON.stringify(
      tags.slice(0, 20).map((username, i) => ({
        username,
        x: 0.5,
        y: Math.min(0.9, 0.15 + (i * 0.7) / Math.max(1, tags.length - 1)),
      })),
    ),
  };
}
const videoTags = (tags: string[] = []): Record<string, string> =>
  tags.length ? { user_tags: JSON.stringify(tags.slice(0, 20).map((username) => ({ username }))) } : {};
const collab = (c: string[] = []): Record<string, string> =>
  c.length ? { collaborators: JSON.stringify(c.slice(0, 3)) } : {};

/** Publishes one photo as a Story (Stories ignore captions). */
export async function publishStoryImage(opts: {
  accessToken: string;
  igUserId: string;
  imageUrl: string;
  tags?: string[];
}) {
  const container = await graphPost<{ id: string }>(`${opts.igUserId}/media`, {
    media_type: "STORIES",
    image_url: opts.imageUrl,
    ...photoTags(opts.tags),
    access_token: opts.accessToken,
  });
  await waitUntilReady(container.id, opts.accessToken);
  return publishContainer(opts.igUserId, container.id, opts.accessToken);
}

/**
 * Starts a video upload: Instagram fetches the video from our public link and processes it, which can take minutes.
 * Returns the container id; check it later with getContainerStatus, then publishContainer.
 */
export async function createVideoContainer(opts: {
  accessToken: string;
  igUserId: string;
  videoUrl: string;
  caption: string;
  as: "REELS" | "STORIES";
  coverUrl?: string | null;
  tagging?: Tagging;
}) {
  const container = await graphPost<{ id: string }>(`${opts.igUserId}/media`, {
    media_type: opts.as,
    video_url: opts.videoUrl,
    ...(opts.as === "REELS"
      ? { caption: opts.caption, share_to_feed: "true", ...collab(opts.tagging?.collaborators) }
      : {}),
    ...videoTags(opts.tagging?.tags),
    access_token: opts.accessToken,
  });
  return container.id;
}

/** FINISHED, IN_PROGRESS, ERROR, EXPIRED or PUBLISHED (plus Meta's explanation when it failed). */
export async function getContainerStatus(containerId: string, accessToken: string) {
  return graphGet<{ status_code?: string; status?: string }>(containerId, {
    fields: "status_code,status",
    access_token: accessToken,
  });
}

/** Publishes a carousel (2–10 images): one container per image, one for the carousel, then publish. */
export async function publishCarousel(opts: {
  accessToken: string;
  igUserId: string;
  imageUrls: string[];
  caption: string;
  tagging?: Tagging;
}): Promise<{ mediaId: string; permalink: string | null }> {
  const { accessToken, igUserId, imageUrls, caption, tagging } = opts;
  if (imageUrls.length < 2 || imageUrls.length > 10) throw new MetaError("A carousel needs 2 to 10 photos.");
  const children = await Promise.all(
    imageUrls.map((url, i) =>
      graphPost<{ id: string }>(`${igUserId}/media`, {
        image_url: url,
        is_carousel_item: "true",
        // People tags go on the first photo.
        ...(i === 0 ? photoTags(tagging?.tags) : {}),
        access_token: accessToken,
      }),
    ),
  );
  await Promise.all(children.map((c) => waitUntilReady(c.id, accessToken)));
  const carousel = await graphPost<{ id: string }>(`${igUserId}/media`, {
    media_type: "CAROUSEL",
    children: children.map((c) => c.id).join(","),
    caption,
    ...collab(tagging?.collaborators),
    access_token: accessToken,
  });
  await waitUntilReady(carousel.id, accessToken);
  return publishContainer(igUserId, carousel.id, accessToken);
}

/** Does this published post still exist on Instagram? null = couldn't tell (e.g. token problem). */
export async function instagramMediaExists(mediaId: string, accessToken: string): Promise<boolean | null> {
  try {
    await graphGet<{ id: string }>(mediaId, { fields: "id", access_token: accessToken });
    return true;
  } catch (err) {
    const e = (
      err instanceof MetaError
        ? (err.details as { error?: { code?: number; error_subcode?: number; message?: string } })
        : null
    )?.error;
    // Code 100 / subcode 33: "Object with ID ... does not exist" → the post was deleted.
    if (e && e.code === 100 && (e.error_subcode === 33 || /does not exist/i.test(e.message ?? ""))) return false;
    return null;
  }
}
