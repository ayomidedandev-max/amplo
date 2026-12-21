// Caption limits and per-platform captions ("Change it for each platform" on the Post page).

export const CAPTION_LIMIT: Record<string, number> = {
  instagram: 2200,
  tiktok: 2200,
  linkedin: 3000,
  facebook: 63206,
};

export const PLATFORM_ORDER = ["instagram", "facebook", "tiktok", "linkedin"];

/** The caption one platform gets: its own text or the main one, with or without the hashtags. */
export function captionFor(opts: { main: string; own: string | null; tags: string[]; withTags: boolean }) {
  const body = (opts.own ?? opts.main).trim();
  return [body, opts.withTags ? opts.tags.join(" ") : ""].filter(Boolean).join("\n\n");
}
