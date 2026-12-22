// Shared helpers for Amplo's AI features (captions, Campaign Studio+). All need ANTHROPIC_API_KEY.
import { createAdminClient } from "./supabase/admin";

export const AI_DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT) || 40;

/** How many AI "units" this workspace has used in the last 24 hours (a caption is 1, a Campaign Studio+ is 5). */
export async function aiUsedToday(organizationId: string) {
  const { count } = await createAdminClient()
    .from("ai_requests")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
  return count ?? 0;
}

export async function recordAiUse(
  organizationId: string,
  userId: string,
  units = 1,
  kind: "caption" | "studio" = "caption",
) {
  await createAdminClient()
    .from("ai_requests")
    .insert(Array.from({ length: units }, () => ({ organization_id: organizationId, user_id: userId, kind })));
}

type Block = { type: string; text?: string };

/** One request to Claude. Returns the text of the reply, or a friendly error. */
export async function askClaude(opts: {
  system: string;
  content: unknown[];
  model?: string;
  maxTokens?: number;
  webSearches?: number;
  timeoutMs?: number;
}): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { ok: false, message: "AI features are coming soon." };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: opts.model || process.env.AI_MODEL || "claude-haiku-5-5",
        max_tokens: opts.maxTokens ?? 1000,
        system: opts.system,
        messages: [{ role: "user", content: opts.content }],
        ...(opts.webSearches
          ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: opts.webSearches }] }
          : {}),
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 30000),
    });
    const data = (await res.json().catch(() => null)) as { content?: Block[]; error?: { message?: string } } | null;
    if (!res.ok) {
      console.error("[ai] request failed:", res.status, data?.error?.message);
      if (/credit/i.test(data?.error?.message ?? ""))
        return { ok: false, message: "AI features are paused for now. Please try again later." };
      return { ok: false, message: "The AI couldn't finish just now. Please try again." };
    }
    const text = (data?.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("")
      .trim();
    return text ? { ok: true, text } : { ok: false, message: "The AI couldn't finish just now. Please try again." };
  } catch (err) {
    console.error("[ai] error:", err);
    return { ok: false, message: "The AI took too long or couldn't be reached. Please try again." };
  }
}
