"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AI_DAILY_LIMIT, aiUsedToday, askClaude, recordAiUse } from "@/lib/ai";
import { blockedBy } from "@/lib/limits";
import { HYPE_SYSTEM, hypePrompt, parseHype } from "@/lib/hype";
import { orgKindLabel } from "@/lib/org-kinds";
import { createAdminClient } from "@/lib/supabase/admin";
import { readDetails } from "@/lib/event-details";
import { formatInZone } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";

const PLAN_UNITS = 5; // a Campaign Studio+ counts as 5 captions towards the daily AI limit

const back = (eventId: string, msg: string) => {
  revalidatePath(`/events/${eventId}`);
  redirect(`/events/${eventId}?msg=${encodeURIComponent(msg)}#hype`);
};

async function loadEvent(eventId: string) {
  const { user, org } = await requireWorkspace();
  const admin = createAdminClient();
  const { data: event } = await admin
    .from("events")
    .select("id, organization_id, name, starts_at, venue, description, audience, goal, vibe, assets")
    .eq("id", eventId)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!event) redirect("/events");
  return { user, org, admin, event };
}

/** Accounts the event's posts go to; falls back to every connected account. */
async function eventAccounts(admin: ReturnType<typeof createAdminClient>, orgId: string, eventId: string) {
  const { data: used } = await admin
    .from("post_variants")
    .select("social_account_id, posts!inner(event_id)")
    .eq("posts.event_id", eventId);
  const ids = [...new Set((used ?? []).map((v) => v.social_account_id as string))];
  const { data: accounts } = await admin
    .from("social_accounts")
    .select("id, platform")
    .eq("organization_id", orgId)
    .in("status", ["connected", "expiring"]);
  const live = accounts ?? [];
  const chosen = ids.length ? live.filter((a) => ids.includes(a.id)) : live;
  return chosen.length ? chosen : live;
}

/**
 * Asks Claude to plan the event's content and saves the ideas (keeping any already added to the calendar).
 * Returns a message for the event page.
 */
async function planEvent(eventId: string, preferences: string | null) {
  const { user, org, admin, event } = await loadEvent(eventId);
  const full = await blockedBy("studioPlans", org.id);
  if (full) return full;
  if ((await aiUsedToday(org.id)) + PLAN_UNITS > AI_DAILY_LIMIT)
    return "This workspace has used today's AI allowance. Try again tomorrow.";

  const start = new Date(event.starts_at);
  const from = new Date(Date.now() + 60 * 60 * 1000);
  const until = new Date(start.getTime() + 3 * 86400000);
  if (until < from) return "This event has already passed, so there's nothing left to plan.";

  const accounts = await eventAccounts(admin, org.id, eventId);
  const platforms = [...new Set(accounts.map((a) => a.platform as string))];
  const days = Math.max(1, Math.round((start.getTime() - Date.now()) / 86400000));
  const count = Math.min(16, Math.max(5, Math.round(days * 0.6) + 4));

  const res = await askClaude({
    system: HYPE_SYSTEM,
    model: process.env.AI_PLAN_MODEL || "claude-sonnet-5-5",
    maxTokens: 9000,
    webSearches: 3,
    timeoutMs: 110000,
    content: [
      {
        type: "text",
        text: hypePrompt({
          org: { name: org.name, kind: orgKindLabel(org.kind, org.kind_other), description: org.description ?? null },
          event: {
            name: event.name,
            startsLocal: formatInZone(event.starts_at, org.timezone),
            venue: event.venue,
            description: event.description,
            audience: event.audience,
            goal: event.goal,
            vibe: event.vibe,
            assets: event.assets,
          },
          todayLocal: formatInZone(new Date().toISOString(), org.timezone),
          platforms,
          count,
          preferences,
        }),
      },
    ],
  });
  if (!res.ok) return res.message;
  const plan = parseHype(res.text, { timeZone: org.timezone, from, until, platforms });
  if (!plan) return "The plan didn't come out right. Please try again.";

  await admin.from("hype_items").delete().eq("event_id", eventId).eq("status", "idea");
  const { count: kept } = await admin
    .from("hype_items")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  await admin.from("hype_items").insert(
    plan.items.map((it, i) => ({
      ...it,
      event_id: eventId,
      organization_id: org.id,
      position: (kept ?? 0) + i,
    })),
  );
  await admin
    .from("events")
    .update({ plan_trends: plan.trends || null, plan_generated_at: new Date().toISOString() })
    .eq("id", eventId);
  await recordAiUse(org.id, user.id, PLAN_UNITS, "studio");
  return `Your Campaign Studio+ plan is ready: ${plan.items.length} ideas. Add the ones you like to your calendar.`;
}

/** "Plan my content" / "Plan again" on an event's page. */
export async function generateHypePlan(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  if (!process.env.ANTHROPIC_API_KEY) back(eventId, "Campaign Studio+ is coming soon.");
  back(eventId, await planEvent(eventId, null));
}

export type StudioState = { status: "idle" } | { status: "error"; message: string };

/** The Campaign Studio+ pop-up on the Events page: creates the event from its details, then plans it. */
export async function createStudioCampaign(_prev: StudioState, formData: FormData): Promise<StudioState> {
  if (!process.env.ANTHROPIC_API_KEY) return { status: "error", message: "Campaign Studio+ is coming soon." };
  const { user, org } = await requireWorkspace();
  const details = readDetails(formData, org.timezone);
  if ("error" in details) return { status: "error", message: details.error! };
  const full = (await blockedBy("studioPlans", org.id)) ?? (await blockedBy("events", org.id));
  if (full) return { status: "error", message: full };
  if ((await aiUsedToday(org.id)) + PLAN_UNITS > AI_DAILY_LIMIT)
    return { status: "error", message: "This workspace has used today's AI allowance. Try again tomorrow." };
  const kinds = formData.getAll("kinds").map(String).filter(Boolean).slice(0, 8).join(", ");

  const { data: event, error } = await createAdminClient()
    .from("events")
    .insert({
      organization_id: org.id,
      name: details.name,
      starts_at: details.startsAt.toISOString(),
      venue: details.venue,
      description: details.description,
      audience: details.audience ?? null,
      goal: details.goal ?? null,
      vibe: details.vibe ?? null,
      assets: details.assets ?? null,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error || !event) return { status: "error", message: "Couldn't save the event. Please try again." };
  back(event.id, await planEvent(event.id, kinds || null));
  return { status: "idle" };
}

/** Turns ideas into draft posts on the event (and calendar). Photos or videos get added when they're made. */
async function addItems(eventId: string, itemIds: string[] | "all") {
  const { user, org, admin } = await loadEvent(eventId);
  let q = admin.from("hype_items").select("*").eq("event_id", eventId).eq("status", "idea");
  if (itemIds !== "all") q = q.in("id", itemIds);
  const { data: items } = await q.order("planned_for");
  if (!items?.length) return 0;
  const accounts = await eventAccounts(admin, org.id, eventId);
  let added = 0;
  for (const it of items) {
    const targets = it.platform === "any" ? accounts : accounts.filter((a) => a.platform === it.platform);
    const { data: post } = await admin
      .from("posts")
      .insert({
        organization_id: org.id,
        created_by: user.id,
        caption: [it.caption || it.idea, (it.hashtags ?? []).join(" ")].filter(Boolean).join("\n\n"),
        status: "draft",
        scheduled_at: it.planned_for,
        event_id: eventId,
        campaign_step: "hype",
      })
      .select("id")
      .single();
    if (!post) continue;
    const use = targets.length ? targets : accounts;
    if (use.length)
      await admin
        .from("post_variants")
        .insert(use.map((a) => ({ post_id: post.id, social_account_id: a.id, status: "pending" })));
    await admin.from("hype_items").update({ status: "added", post_id: post.id }).eq("id", it.id);
    added++;
  }
  revalidatePath("/calendar");
  revalidatePath("/home");
  return added;
}

export async function addHypeItem(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const n = await addItems(eventId, [String(formData.get("item_id") || "")]);
  back(eventId, n ? "Added to your calendar as a draft. Add the photo or video when it's ready." : "Already added.");
}

export async function addAllHype(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const n = await addItems(eventId, "all");
  back(eventId, n ? `Added ${n} ideas to your calendar as drafts.` : "Everything is already on your calendar.");
}

export async function dismissHypeItem(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const { admin } = await loadEvent(eventId);
  await admin
    .from("hype_items")
    .delete()
    .eq("id", String(formData.get("item_id") || ""))
    .eq("event_id", eventId)
    .eq("status", "idea");
  back(eventId, "Idea removed.");
}
