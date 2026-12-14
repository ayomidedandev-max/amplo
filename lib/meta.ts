// Everything that talks to Meta's Graph API lives here.
// Flow: Instagram API with Unified Login → token exchange → publish an image.

import { config } from "./config";

export type InstagramAccount = { id: string; username: string };

export class MetaError extends Error {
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

async function graphGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(graphUrl(path));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { cache: "no-store" });
  return handle<T>(res);
}

async function graphPost<T>(path: string, params: Record<string, string>): Promise<T> {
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
    throw new MetaError(err?.message || `Meta returned HTTP ${res.status}`, body);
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

/** The Instagram professional accounts the person allowed Stack to use. */
export async function getInstagramAccounts(accessToken: string): Promise<InstagramAccount[]> {
  const data = await graphGet<{ data: InstagramAccount[] }>("me/assigned_instagram_accounts", {
    fields: "id,username",
    access_token: accessToken,
  });
  return data.data ?? [];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Publishes a single image post. Instagram needs three steps:
 * 1. create a media container from a public JPEG URL,
 * 2. wait until the container is FINISHED,
 * 3. publish the container.
 */
export async function publishImage(opts: {
  accessToken: string;
  igUserId: string;
  imageUrl: string;
  caption: string;
}): Promise<{ mediaId: string; permalink: string | null }> {
  const { accessToken, igUserId, imageUrl, caption } = opts;

  const container = await graphPost<{ id: string }>(`${igUserId}/media`, {
    image_url: imageUrl,
    caption,
    access_token: accessToken,
  });

  // Images are usually ready within seconds; give up after ~40s.
  for (let attempt = 0; attempt < 20; attempt++) {
    const status = await graphGet<{ status_code?: string }>(container.id, {
      fields: "status_code",
      access_token: accessToken,
    });
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new MetaError(`Instagram could not process the image (status ${status.status_code}).`, status);
    }
    if (attempt === 19) throw new MetaError("Instagram took too long to process the image. Try again.");
    await sleep(2000);
  }

  const published = await graphPost<{ id: string }>(`${igUserId}/media_publish`, {
    creation_id: container.id,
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
