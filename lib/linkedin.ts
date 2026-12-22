// LinkedIn: "Sign In with LinkedIn using OpenID Connect" (who you are) + "Share on LinkedIn" (post as you).
// Posts go to the person's own profile. Company Page posting needs LinkedIn's vetted Community Management API.
import "server-only";
import { config } from "@/lib/config";

export class LinkedInError extends Error {
  /** True when the message is the platform's own text. Never show it as is: see lib/plain-errors.ts. */
  raw = false;
  constructor(
    message: string,
    public status?: number,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const LINKEDIN_SCOPES = "openid profile email w_member_social";

export function buildLinkedInLoginUrl(state: string) {
  const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.linkedinClientId);
  url.searchParams.set("redirect_uri", config.linkedinRedirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", LINKEDIN_SCOPES);
  return url.toString();
}

function rawError(message: string, status: number, body: unknown) {
  const e = new LinkedInError(message, status, body);
  e.raw = true;
  return e;
}

export async function exchangeLinkedInCode(code: string) {
  const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.linkedinRedirectUri,
      client_id: config.linkedinClientId,
      client_secret: config.linkedinClientSecret,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token)
    throw rawError(body.error_description || `LinkedIn login failed (HTTP ${res.status})`, res.status, body);
  return {
    accessToken: body.access_token as string,
    expiresAt: new Date(Date.now() + Number(body.expires_in ?? 5184000) * 1000), // ~60 days
  };
}

export async function getLinkedInProfile(accessToken: string) {
  const res = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.sub) throw new LinkedInError("Couldn't read your LinkedIn profile.", res.status, body);
  return {
    id: body.sub as string,
    name: (body.name as string) || "LinkedIn member",
    picture: (body.picture as string | undefined) ?? null,
  };
}

async function api(path: string, accessToken: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.linkedin.com/rest/${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      "linkedin-version": config.linkedinVersion,
      "x-restli-protocol-version": "2.0.0",
      "content-type": "application/json",
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg =
      res.status === 401
        ? "LinkedIn login expired. Reconnect LinkedIn in Settings."
        : body.message || `LinkedIn returned HTTP ${res.status}`;
    throw res.status === 401 ? new LinkedInError(msg, res.status, body) : rawError(msg, res.status, body);
  }
  return res;
}

/**
 * LinkedIn's "little text" format treats some characters as markup, and unescaped ones can cut a post short.
 * Hashtags become real LinkedIn hashtags; everything else is escaped.
 */
export function toLittleText(text: string) {
  const escape = (s: string) => s.replace(/[\\|{}@[\]()<>#*_~]/g, (c) => `\\${c}`);
  const parts: string[] = [];
  let last = 0;
  for (const m of text.matchAll(/(^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]+)/gu)) {
    const start = m.index! + m[1].length;
    parts.push(escape(text.slice(last, start)));
    parts.push(`{hashtag|\\#|${m[2]}}`);
    last = start + 1 + m[2].length;
  }
  parts.push(escape(text.slice(last)));
  return parts.join("");
}

async function uploadImage(accessToken: string, owner: string, imageUrl: string) {
  const init = await api("images?action=initializeUpload", accessToken, {
    method: "POST",
    body: JSON.stringify({ initializeUploadRequest: { owner } }),
  });
  const { value } = (await init.json()) as { value: { uploadUrl: string; image: string } };
  const img = await fetch(imageUrl);
  if (!img.ok) throw new LinkedInError("Couldn't read the photo to send to LinkedIn.");
  const put = await fetch(value.uploadUrl, {
    method: "PUT",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "image/jpeg" },
    body: Buffer.from(await img.arrayBuffer()),
  });
  if (!put.ok) throw new LinkedInError(`LinkedIn didn't accept the photo (HTTP ${put.status}).`, put.status);
  return value.image;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Uploads a video in the parts LinkedIn asks for, then waits (briefly) for LinkedIn to process it. */
async function uploadVideo(accessToken: string, owner: string, videoUrl: string) {
  const file = await fetch(videoUrl);
  if (!file.ok) throw new LinkedInError("Couldn't read the video to send to LinkedIn.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const init = await api("videos?action=initializeUpload", accessToken, {
    method: "POST",
    body: JSON.stringify({
      initializeUploadRequest: { owner, fileSizeBytes: bytes.length, uploadCaptions: false, uploadThumbnail: false },
    }),
  });
  const { value } = (await init.json()) as {
    value: {
      video: string;
      uploadToken?: string;
      uploadInstructions: { uploadUrl: string; firstByte: number; lastByte: number }[];
    };
  };
  const etags: string[] = [];
  for (const part of value.uploadInstructions) {
    const put = await fetch(part.uploadUrl, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: bytes.subarray(part.firstByte, part.lastByte + 1),
    });
    if (!put.ok) throw new LinkedInError(`LinkedIn didn't accept the video (HTTP ${put.status}).`, put.status);
    etags.push(put.headers.get("etag") ?? "");
  }
  await api("videos?action=finalizeUpload", accessToken, {
    method: "POST",
    body: JSON.stringify({
      finalizeUploadRequest: { video: value.video, uploadToken: value.uploadToken ?? "", uploadedPartIds: etags },
    }),
  });
  // LinkedIn processes the video; give it up to ~40 s so the post doesn't go out before the video is ready.
  for (let i = 0; i < 20; i++) {
    const res = await api(`videos/${encodeURIComponent(value.video)}`, accessToken, { method: "GET" });
    const info = (await res.json().catch(() => ({}))) as { status?: string };
    if (info.status === "AVAILABLE") break;
    if (info.status === "PROCESSING_FAILED") throw new LinkedInError("LinkedIn couldn't process the video.");
    await sleep(2000);
  }
  return value.video;
}

/** Posts to the member's profile: text only, one photo, several photos (2–20), or one video. */
export async function publishLinkedIn(opts: {
  accessToken: string;
  personId: string;
  caption: string;
  imageUrls: string[];
  videoUrl?: string | null;
}): Promise<{ postUrn: string; permalink: string }> {
  const author = `urn:li:person:${opts.personId}`;
  if (opts.videoUrl) {
    const video = await uploadVideo(opts.accessToken, author, opts.videoUrl);
    return createPost(opts.accessToken, author, opts.caption, { media: { id: video } });
  }
  const images: string[] = [];
  for (const url of opts.imageUrls.slice(0, 20)) images.push(await uploadImage(opts.accessToken, author, url));
  const content =
    images.length === 0
      ? undefined
      : images.length === 1
        ? { media: { id: images[0] } }
        : { multiImage: { images: images.map((id) => ({ id, altText: "" })) } };
  return createPost(opts.accessToken, author, opts.caption, content);
}

async function createPost(accessToken: string, author: string, caption: string, content?: object) {
  const res = await api("posts", accessToken, {
    method: "POST",
    body: JSON.stringify({
      author,
      commentary: toLittleText(caption),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(content ? { content } : {}),
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  const postUrn = res.headers.get("x-restli-id") ?? "";
  return {
    postUrn,
    permalink: postUrn ? `https://www.linkedin.com/feed/update/${postUrn}/` : "https://www.linkedin.com/feed/",
  };
}
