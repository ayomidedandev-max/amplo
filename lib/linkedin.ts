// LinkedIn: "Sign In with LinkedIn using OpenID Connect" (who you are) + "Share on LinkedIn" (post as you).
// Posts go to the person's own profile. Company Page posting needs LinkedIn's vetted Community Management API.
import "server-only";
import { config } from "@/lib/config";

export class LinkedInError extends Error {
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
    throw new LinkedInError(body.error_description || `LinkedIn login failed (HTTP ${res.status})`, res.status, body);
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
  return { id: body.sub as string, name: (body.name as string) || "LinkedIn member" };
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
    throw new LinkedInError(msg, res.status, body);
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

/** Posts to the member's profile: text only, one photo, or several (2–20). */
export async function publishLinkedIn(opts: {
  accessToken: string;
  personId: string;
  caption: string;
  imageUrls: string[];
}): Promise<{ postUrn: string; permalink: string }> {
  const author = `urn:li:person:${opts.personId}`;
  const images: string[] = [];
  for (const url of opts.imageUrls.slice(0, 20)) images.push(await uploadImage(opts.accessToken, author, url));
  const content =
    images.length === 0
      ? undefined
      : images.length === 1
        ? { media: { id: images[0] } }
        : { multiImage: { images: images.map((id) => ({ id, altText: "" })) } };
  const res = await api("posts", opts.accessToken, {
    method: "POST",
    body: JSON.stringify({
      author,
      commentary: toLittleText(opts.caption),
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
