// Facebook Pages: connecting (which Pages the person runs) and posting to them.
// Uses the same Meta app as Instagram, with its own login configuration (META_PAGES_CONFIG_ID).
import { config } from "./config";
import { graphGet, graphPost, MetaError } from "./meta";

export type FacebookPage = { id: string; name: string; accessToken: string; picture: string | null };

/** Facebook's login window, asking for the Pages the person wants Amplo to post to. */
export function buildPagesLoginUrl(state: string): string {
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.searchParams.set("client_id", config.metaAppId);
  url.searchParams.set("config_id", config.metaPagesConfigId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  return url.toString();
}

/** Swaps the short login token for a long one, so the Page tokens made from it keep working. */
export async function longLivedToken(accessToken: string): Promise<string> {
  const data = await graphGet<{ access_token: string }>("oauth/access_token", {
    grant_type: "fb_exchange_token",
    client_id: config.metaAppId,
    client_secret: config.metaAppSecret,
    fb_exchange_token: accessToken,
  });
  return data.access_token;
}

/** The Pages the person shared and is allowed to post to. */
export async function getPages(userToken: string): Promise<FacebookPage[]> {
  const data = await graphGet<{
    data?: {
      id: string;
      name: string;
      access_token?: string;
      tasks?: string[];
      picture?: { data?: { url?: string } };
    }[];
  }>("me/accounts", {
    fields: "id,name,access_token,tasks,picture.type(large)",
    limit: "100",
    access_token: userToken,
  });
  return (data.data ?? [])
    .filter((p) => p.access_token && (!p.tasks || p.tasks.includes("CREATE_CONTENT")))
    .map((p) => ({
      id: p.id,
      name: p.name,
      accessToken: p.access_token!,
      picture: p.picture?.data?.url ?? null,
    }));
}

/** Current name and picture of a connected Page. */
export async function getPageProfile(pageId: string, accessToken: string) {
  const p = await graphGet<{ name?: string; picture?: { data?: { url?: string } } }>(pageId, {
    fields: "name,picture.type(large)",
    access_token: accessToken,
  });
  return { name: p.name, picture: p.picture?.data?.url ?? null };
}

async function permalink(id: string, accessToken: string): Promise<string | null> {
  try {
    const p = await graphGet<{ permalink_url?: string }>(id, { fields: "permalink_url", access_token: accessToken });
    if (!p.permalink_url) return null;
    return new URL(p.permalink_url, "https://www.facebook.com").toString(); // videos return a path only
  } catch {
    return null; // the post is live even if we can't fetch its link
  }
}

type PageAuth = { accessToken: string; pageId: string };

/** Publishes text, one photo or several photos as one Page post. */
export async function publishToPage(opts: PageAuth & { caption: string; imageUrls: string[] }) {
  const { accessToken, pageId, caption, imageUrls } = opts;
  let postId: string;
  if (imageUrls.length === 1) {
    const res = await graphPost<{ id: string; post_id?: string }>(`${pageId}/photos`, {
      url: imageUrls[0],
      ...(caption ? { caption } : {}),
      access_token: accessToken,
    });
    postId = res.post_id ?? res.id;
  } else {
    if (imageUrls.length === 0 && !caption.trim())
      throw new MetaError("Facebook posts need a caption, photo or video.");
    // Several photos: upload each without showing it, then attach them all to one post.
    const attached: Record<string, string> = {};
    for (const [i, url] of imageUrls.entries()) {
      const photo = await graphPost<{ id: string }>(`${pageId}/photos`, {
        url,
        published: "false",
        access_token: accessToken,
      });
      attached[`attached_media[${i}]`] = JSON.stringify({ media_fbid: photo.id });
    }
    const res = await graphPost<{ id: string }>(`${pageId}/feed`, {
      message: caption,
      ...attached,
      access_token: accessToken,
    });
    postId = res.id;
  }
  return { mediaId: postId, permalink: await permalink(postId, accessToken) };
}

/** Hands Facebook the video's link. It publishes by itself once processed; check with getPageVideo. */
export async function startPageVideo(opts: PageAuth & { caption: string; videoUrl: string }) {
  const res = await graphPost<{ id: string }>(`${opts.pageId}/videos`, {
    file_url: opts.videoUrl,
    ...(opts.caption ? { description: opts.caption } : {}),
    access_token: opts.accessToken,
  });
  return res.id;
}

export async function getPageVideo(videoId: string, accessToken: string) {
  const v = await graphGet<{ status?: { video_status?: string } }>(videoId, {
    fields: "status",
    access_token: accessToken,
  });
  const state = v.status?.video_status ?? "";
  if (state === "ready") return { state: "ready" as const, permalink: await permalink(videoId, accessToken) };
  if (["error", "expired", "upload_failed"].includes(state)) return { state: "error" as const, permalink: null };
  return { state: "processing" as const, permalink: null };
}

/**
 * Does this Page post still exist? Facebook gives the same "does not exist" answer when the app has lost permission,
 * so a post only counts as deleted if we can still read the Page's other posts. null = couldn't tell.
 */
export async function pagePostExists(postId: string, pageId: string, accessToken: string): Promise<boolean | null> {
  try {
    await graphGet(postId, { fields: "id", access_token: accessToken });
    return true;
  } catch (err) {
    const e = (err instanceof MetaError ? (err.details as { error?: { code?: number; error_subcode?: number } }) : null)
      ?.error;
    if (!e || e.code !== 100 || e.error_subcode !== 33) return null;
  }
  try {
    await graphGet(`${pageId}/feed`, { fields: "id", limit: "1", access_token: accessToken });
    return false;
  } catch {
    return null;
  }
}
