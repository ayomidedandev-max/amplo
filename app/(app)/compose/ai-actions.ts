"use server";

import { PLATFORM_NAME } from "@/lib/platforms";
import { orgKindLabel } from "@/lib/org-kinds";
import { blockedBy } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/workspace";

export type CaptionResult = { ok: true; caption: string } | { ok: false; message: string; soon?: boolean };

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT) || 40;
const MODEL = process.env.AI_MODEL || "claude-haiku-5-5";

/** Writes one caption with Claude from a short note, the current draft and (optionally) a small copy of the photo. */
export async function suggestCaption(input: {
  note: string;
  current: string;
  platforms: string[];
  image?: string | null; // data:image/jpeg;base64,...
}): Promise<CaptionResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { ok: false, soon: true, message: "AI captions are coming soon." };

  const { user, org } = await requireWorkspace();
  const note = String(input.note || "")
    .trim()
    .slice(0, 400);
  const current = String(input.current || "")
    .trim()
    .slice(0, 2200);
  if (!note && !current && !input.image)
    return { ok: false, message: "Add a short note about the post first, so there's something to go on." };

  const full = await blockedBy("aiCaptions", org.id);
  if (full) return { ok: false, message: full };

  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from("ai_requests")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", org.id)
    .gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT)
    return { ok: false, message: `This workspace has used today's ${DAILY_LIMIT} AI captions. More tomorrow.` };

  const platforms = [...new Set(input.platforms)].map((p) => PLATFORM_NAME[p] ?? p).join(", ") || "Instagram";
  const about = [
    `Organization: ${org.name}`,
    `Type: ${orgKindLabel(org.kind, org.kind_other)}`,
    org.description ? `About them: ${String(org.description).slice(0, 400)}` : "",
    `Posting to: ${platforms}`,
  ]
    .filter(Boolean)
    .join("\n");

  const content: unknown[] = [];
  const m = typeof input.image === "string" && input.image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (m && m[2].length < 2_000_000)
    content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
  content.push({
    type: "text",
    text: [
      about,
      "",
      note ? `What the caption should be like: ${note}` : "",
      current ? `Their draft so far (improve or rewrite it):\n${current}` : "",
      "",
      "Write the caption now.",
    ]
      .filter((l) => l !== "")
      .join("\n"),
  });

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 700,
        system:
          "You write social media captions for organizations. Write exactly one caption, ready to post, in clear, warm, natural English that matches the note. " +
          "Fit the platforms: short and punchy for Instagram and TikTok, a little more professional for LinkedIn. " +
          "Do not add hashtags (the app adds those separately) and do not use emojis, unless the note asks for them. " +
          "If there's a photo, you may refer to what's in it, but never guess names of people. " +
          "Reply with the caption text only: no quotes, no title, no options, no explanation.",
        messages: [{ role: "user", content }],
      }),
      signal: AbortSignal.timeout(30000),
    });
    const data = (await res.json().catch(() => null)) as {
      content?: { type: string; text?: string }[];
      error?: { type?: string; message?: string };
    } | null;
    if (!res.ok) {
      console.error("[ai] caption failed:", res.status, data?.error?.message);
      if (res.status === 400 && /credit/i.test(data?.error?.message ?? ""))
        return { ok: false, message: "AI captions are paused for now. Please try again later." };
      return { ok: false, message: "Couldn't write a caption just now. Please try again." };
    }
    const caption = (data?.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("")
      .trim()
      .replace(/^["“]|["”]$/g, "");
    if (!caption) return { ok: false, message: "Couldn't write a caption just now. Please try again." };
    await admin.from("ai_requests").insert({ organization_id: org.id, user_id: user.id, kind: "caption" });
    return { ok: true, caption: caption.slice(0, 2200) };
  } catch (err) {
    console.error("[ai] caption error:", err);
    return { ok: false, message: "Couldn't write a caption just now. Please try again." };
  }
}
