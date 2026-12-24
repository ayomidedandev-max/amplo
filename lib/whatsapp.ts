// Builds the "Share to WhatsApp" message: the caption, then a link for every platform the post went out on.
import { accountHandle, PLATFORM_NAME } from "./platforms";
import { PLATFORM_ORDER } from "./captions";

export const ENDING_MAX = 300;

export type SharedLink = { platform: string; label: string; url: string | null };

/** Hashtags at the very end do nothing on WhatsApp, so they're left out. */
export function withoutEndHashtags(caption: string) {
  const lines = caption.trimEnd().split("\n");
  while (lines.length && /^(\s*#[\p{L}\p{N}_]+)*\s*$/u.test(lines[lines.length - 1])) lines.pop();
  return lines.join("\n").trim();
}

/** A link we can show. LinkedIn's bare feed address is only a stand-in, so it doesn't count. */
export function realLink(url: string | null): string | null {
  if (!url || !/^https:\/\//i.test(url)) return null;
  return /linkedin\.com\/feed\/?$/i.test(url) ? null : url;
}

export function shareLinks(variants: { platform: string; username: string; permalink: string | null }[]): SharedLink[] {
  const count = (p: string) => variants.filter((v) => v.platform === p).length;
  const rank = (p: string) => (PLATFORM_ORDER.indexOf(p) + 1 || 99) as number;
  return [...variants]
    .sort((a, b) => rank(a.platform) - rank(b.platform))
    .map((v) => ({
      platform: v.platform,
      // Two accounts on one platform? Say which is which.
      label:
        (PLATFORM_NAME[v.platform] ?? v.platform) +
        (count(v.platform) > 1 ? ` (${accountHandle(v.platform, v.username)})` : ""),
      url: realLink(v.permalink),
    }));
}

export const linkLine = (l: { label: string; url: string }) => `${l.label}: ${l.url}`;

export function whatsappMessage(caption: string, links: SharedLink[]) {
  const lines = links.filter((l): l is SharedLink & { url: string } => !!l.url).map(linkLine);
  return [withoutEndHashtags(caption), lines.join("\n")].filter(Boolean).join("\n\n");
}

/** Adds a pasted link under the ones already there, or at the end. */
export function addLinkLine(message: string, line: string) {
  const lines = message.trimEnd().split("\n");
  let last = -1;
  lines.forEach((l, i) => {
    if (/^[^:\n]{2,60}: https:\/\/\S+$/.test(l.trim())) last = i;
  });
  if (last < 0) return [message.trimEnd(), line].filter(Boolean).join("\n\n");
  lines.splice(last + 1, 0, line);
  return lines.join("\n");
}

export const fullMessage = (message: string, ending: string) =>
  [message.trim(), ending.trim()].filter(Boolean).join("\n\n");
