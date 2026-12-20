// Campaign Studio+: asks Claude for a content calendar for an event, and checks what comes back.
import { zonedTimeToUtc } from "./time";

export const HYPE_FORMATS = ["reel", "carousel", "graphic", "story", "poll", "video", "text", "live"] as const;
export const FORMAT_LABEL: Record<string, string> = {
  reel: "Reel / TikTok",
  carousel: "Carousel",
  graphic: "Graphic",
  story: "Story",
  poll: "Poll / Q&A",
  video: "Video",
  text: "Text post",
  live: "Live",
};
export const GOALS = [
  "Get people to come",
  "Sell tickets",
  "Build awareness",
  "Raise funds or donations",
  "Grow our following",
] as const;

export type HypeItem = {
  planned_for: string;
  platform: string;
  format: string;
  title: string;
  idea: string;
  visual: string | null;
  caption: string | null;
  purpose: string | null;
  hashtags: string[];
};

/** The size to make each kind of post, so nothing gets cropped on the platform. */
export function postSize(format: string, platform: string) {
  if (["reel", "story", "video", "live"].includes(format)) return "1080 × 1920 px (9:16, vertical)";
  if (platform === "linkedin") return format === "text" ? "No image needed" : "1200 × 1200 px (1:1, square)";
  if (format === "text") return "No image needed";
  return "1080 × 1350 px (4:5, portrait)";
}

export const HYPE_SYSTEM = [
  "You are a senior social media strategist who plans event content for organizations in Nigeria and across Africa.",
  "Plan a content calendar that builds real excitement: a varied mix of teasers, behind-the-scenes, people and speaker spotlights,",
  "countdowns, engagement posts (polls, questions, challenges), reminders, live coverage on the day, and recap and thank-you posts after.",
  "Ideas must be specific and doable by a small volunteer team with phones and free design tools. Say exactly what to film or design.",
  "Use what the organization actually has (speakers, sponsors, photos) and suit the audience and vibe.",
  "If web search is available, first check what content formats and trends are currently popular on Instagram and TikTok (especially in Nigeria)",
  "and use relevant ones, but never invent specific trending sounds or hashtags you didn't find.",
  "Write captions in clear, warm, natural English, with no emojis unless the vibe clearly calls for them, and no hashtags inside the caption.",
  "Give each post 3 to 8 hashtags in a separate list: a short one for the event itself, the organization's, and relevant ones people in that audience and place actually use. Never claim a hashtag is trending unless you found that.",
  "If the organization says which kinds of posts they want, lean on those.",
  "Reply with JSON only, no other text, in exactly this shape:",
  '{"trends":"one or two sentences on the current trends you used, or empty","items":[{"date":"YYYY-MM-DD","time":"HH:MM","platform":"instagram|tiktok|linkedin|facebook|any","format":"reel|carousel|graphic|story|poll|video|text|live","title":"short name","idea":"what the post is, 1-2 sentences","visual":"what to film or design: shots, layout, on-screen text","caption":"ready-to-post draft caption","purpose":"why this helps, a few words","hashtags":["#tag1","#tag2"]}]}',
].join(" ");

/** The details Claude gets about the event and organization. */
export function hypePrompt(input: {
  org: { name: string; kind: string; description: string | null };
  event: {
    name: string;
    startsLocal: string;
    venue: string | null;
    description: string | null;
    audience: string | null;
    goal: string | null;
    vibe: string | null;
    assets: string | null;
  };
  todayLocal: string;
  platforms: string[];
  count: number;
  preferences?: string | null;
}) {
  const e = input.event;
  return [
    `Organization: ${input.org.name} (${input.org.kind || "organization"})`,
    input.org.description ? `About them: ${input.org.description}` : "",
    `Event: ${e.name}`,
    `When: ${e.startsLocal}`,
    e.venue ? `Where: ${e.venue}` : "",
    e.description ? `About the event: ${e.description}` : "",
    e.audience ? `Audience: ${e.audience}` : "",
    e.goal ? `Main goal: ${e.goal}` : "",
    e.vibe ? `Vibe: ${e.vibe}` : "",
    e.assets ? `What they have to work with: ${e.assets}` : "",
    `Accounts they post to: ${input.platforms.join(", ") || "Instagram"}`,
    input.preferences ? `Kinds of posts they want: ${input.preferences}` : "",
    `Today is ${input.todayLocal}. Plan about ${input.count} posts, dated from tomorrow until two days after the event, spread sensibly (busier close to the event).`,
    "Use only the platforms listed (or 'any').",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Pulls the plan out of Claude's reply and drops anything malformed or out of range. */
export function parseHype(
  text: string,
  opts: { timeZone: string; from: Date; until: Date; platforms: string[] },
): { trends: string; items: HypeItem[] } | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: { trends?: unknown; items?: unknown };
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(raw.items)) return null;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const allowed = new Set([...opts.platforms, "any"]);
  const items: HypeItem[] = [];
  for (const it of raw.items as Record<string, unknown>[]) {
    const date = str(it.date, 10);
    const t = str(it.time, 5);
    const time = /^\d{1,2}:\d{2}$/.test(t) ? t.padStart(5, "0") : "18:00";
    const at = /^\d{4}-\d{2}-\d{2}$/.test(date) ? zonedTimeToUtc(`${date}T${time}`, opts.timeZone) : null;
    const title = str(it.title, 120);
    const idea = str(it.idea, 600);
    if (!at || !title || !idea) continue;
    if (at < opts.from || at > opts.until) continue;
    const platform = allowed.has(str(it.platform, 20).toLowerCase()) ? str(it.platform, 20).toLowerCase() : "any";
    const format = (HYPE_FORMATS as readonly string[]).includes(str(it.format, 20).toLowerCase())
      ? str(it.format, 20).toLowerCase()
      : "graphic";
    items.push({
      planned_for: at.toISOString(),
      platform,
      format,
      title,
      idea,
      visual: str(it.visual, 800) || null,
      caption: str(it.caption, 2200) || null,
      purpose: str(it.purpose, 120) || null,
      hashtags: (Array.isArray(it.hashtags) ? it.hashtags : [])
        .map((h) => (typeof h === "string" ? h.trim().replace(/^#*/, "#").replace(/\s+/g, "") : ""))
        .filter((h) => /^#[\p{L}\p{N}_]{2,40}$/u.test(h))
        .slice(0, 10),
    });
    if (items.length >= 20) break;
  }
  items.sort((a, b) => a.planned_for.localeCompare(b.planned_for));
  return items.length ? { trends: str(raw.trends, 400), items } : null;
}
