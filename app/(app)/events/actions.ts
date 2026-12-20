"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { STEP_LABEL, type CampaignStep } from "@/lib/campaign";
import { applyEventChange, createCampaignPosts, type EventRow } from "@/lib/events";
import { deleteOriginal, downloadOriginal, prepareForInstagram, storePublicJpeg } from "@/lib/media";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { zonedTimeToUtc } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";

export type EventFormState = { status: "idle" } | { status: "error"; message: string };

const MAX_DAYS_AHEAD = 74;
const EVENT_COLS =
  "id, organization_id, name, starts_at, venue, description, flyer_path, flyer_url, flyer_width, flyer_height";

function readDetails(formData: FormData, timeZone: string) {
  const name = String(formData.get("name") || "").trim();
  const date = String(formData.get("date") || "");
  const time = String(formData.get("time") || "");
  const venue = String(formData.get("venue") || "").trim() || null;
  const description = String(formData.get("description") || "").trim() || null;
  const extra = (k: string, max: number) =>
    String(formData.get(k) || "")
      .trim()
      .slice(0, max) || null;
  const hype = {
    audience: extra("audience", 200),
    goal: extra("goal", 60),
    vibe: extra("vibe", 120),
    assets: extra("assets", 500),
  };
  if (!name) return { error: "Give the event a name." };
  if (name.length > 120) return { error: "Keep the event name under 120 characters." };
  if (venue && venue.length > 160) return { error: "Keep the venue under 160 characters." };
  if (description && description.length > 500) return { error: "Keep the description under 500 characters." };
  const startsAt = zonedTimeToUtc(`${date}T${time}`, timeZone);
  if (!startsAt) return { error: "Pick the event's date and start time." };
  if (startsAt.getTime() < Date.now() + 60 * 60 * 1000) return { error: "The event needs to be in the future." };
  if (startsAt.getTime() > Date.now() + MAX_DAYS_AHEAD * 86400000)
    return { error: `Events can be up to ${MAX_DAYS_AHEAD} days away for now (Instagram scheduling limit).` };
  return { name, venue, description, startsAt, ...hype };
}

export async function createEvent(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const { user, org } = await requireWorkspace();
  const details = readDetails(formData, org.timezone);
  if ("error" in details) return { status: "error", message: details.error! };
  const flyerRef = String(formData.get("flyer") || "");
  const accountIds = formData.getAll("account_ids").map(String).filter(Boolean);
  if (accountIds.length === 0) return { status: "error", message: "Choose at least one account for the campaign." };

  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id")
    .eq("organization_id", org.id)
    .in("status", ["connected", "expiring"])
    .in("id", accountIds);
  if (!accounts || accounts.length !== accountIds.length)
    return { status: "error", message: "One of those accounts isn't connected to this workspace any more." };

  // The flyer is kept whole (never cropped) and stored once; every post shares it.
  let flyer: { path: string; publicUrl: string; width: number; height: number } | null = null;
  if (flyerRef) {
    try {
      const prepared = await prepareForInstagram(await downloadOriginal(org.id, flyerRef), "fit");
      const saved = await storePublicJpeg(org.id, prepared.buffer);
      flyer = { ...saved, width: prepared.width, height: prepared.height };
      await deleteOriginal(flyerRef);
    } catch (err) {
      return { status: "error", message: err instanceof Error ? err.message : "Couldn't process the flyer." };
    }
  }

  const { data: event, error } = await supabase
    .from("events")
    .insert({
      organization_id: org.id,
      name: details.name,
      starts_at: details.startsAt.toISOString(),
      venue: details.venue,
      description: details.description,
      audience: details.audience,
      goal: details.goal,
      vibe: details.vibe,
      assets: details.assets,
      flyer_path: flyer?.path ?? null,
      flyer_url: flyer?.publicUrl ?? null,
      flyer_width: flyer?.width ?? null,
      flyer_height: flyer?.height ?? null,
      created_by: user.id,
    })
    .select(EVENT_COLS)
    .single();
  if (error || !event) return { status: "error", message: error?.message ?? "Couldn't save the event." };

  await createCampaignPosts({
    event: event as EventRow,
    userId: user.id,
    timeZone: org.timezone,
    accountIds,
    insertPost: async (row) => {
      const { data } = await supabase.from("posts").insert(row).select("id").single();
      return data?.id ?? null;
    },
  });
  redirect(`/events/${event.id}?msg=created`);
}

async function ownEvent(id: string) {
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select(EVENT_COLS)
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  return data ? { user, org, supabase, event: data as EventRow } : null;
}

const back = (id: string, msg?: string) => {
  revalidatePath(`/events/${id}`);
  revalidatePath("/events");
  revalidatePath("/home");
  redirect(`/events/${id}${msg ? `?msg=${encodeURIComponent(msg)}` : ""}`);
};

export async function updateEvent(formData: FormData) {
  const found = await ownEvent(String(formData.get("event_id") || ""));
  if (!found) redirect("/events");
  const details = readDetails(formData, found.org.timezone);
  if ("error" in details) back(found.event.id, details.error);
  const d = details as Exclude<typeof details, { error: string }>;
  const { data: after } = await found.supabase
    .from("events")
    .update({
      name: d.name,
      venue: d.venue,
      description: d.description,
      audience: d.audience,
      goal: d.goal,
      vibe: d.vibe,
      assets: d.assets,
      starts_at: d.startsAt.toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", found.event.id)
    .select(EVENT_COLS)
    .single();
  if (after) await applyEventChange(found.event, after as EventRow, found.org.timezone);
  back(found.event.id, "Event updated. Posts that aren't out yet moved with it.");
}

async function campaignPost(eventId: string, postId: string) {
  const found = await ownEvent(eventId);
  if (!found) return null;
  const { data: post } = await found.supabase
    .from("posts")
    .select("id, status, scheduled_at, campaign_step, media(id), post_variants(id)")
    .eq("id", postId)
    .eq("event_id", eventId)
    .is("deleted_at", null)
    .maybeSingle();
  return post ? { ...found, post } : null;
}

/** Problem that stops a draft being scheduled, if any. */
function blocker(post: { scheduled_at: string | null; media: unknown[]; post_variants: unknown[] }) {
  if (post.media.length === 0) return "needs a photo first. Tap Edit to add one";
  if (post.post_variants.length === 0) return "has no account to post to. Tap Edit to choose one";
  if (!post.scheduled_at || new Date(post.scheduled_at).getTime() < Date.now() + 2 * 60 * 1000)
    return "has a time that's already passed. Tap Edit to pick a new one";
  return null;
}

export async function scheduleStep(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const found = await campaignPost(eventId, String(formData.get("post_id") || ""));
  if (!found) back(eventId);
  const { post } = found!;
  const label = STEP_LABEL[post.campaign_step as CampaignStep] ?? "This post";
  const problem = blocker(post);
  if (problem) back(eventId, `${label} ${problem}.`);
  await createAdminClient()
    .from("posts")
    .update({ status: "scheduled", updated_at: new Date().toISOString() })
    .eq("id", post.id)
    .eq("status", "draft");
  back(eventId, `${label} is scheduled.`);
}

export async function unscheduleStep(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const found = await campaignPost(eventId, String(formData.get("post_id") || ""));
  if (!found) back(eventId);
  await createAdminClient()
    .from("posts")
    .update({ status: "draft", updated_at: new Date().toISOString() })
    .eq("id", found!.post.id)
    .eq("status", "scheduled");
  back(eventId, "Moved back to drafts. It won't post until you schedule it again.");
}

export async function removeStep(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const found = await campaignPost(eventId, String(formData.get("post_id") || ""));
  if (!found) back(eventId);
  await createAdminClient().from("posts").delete().eq("id", found!.post.id).in("status", ["draft", "scheduled"]);
  back(eventId, "Post removed from the campaign.");
}

export async function scheduleAll(formData: FormData) {
  const eventId = String(formData.get("event_id") || "");
  const found = await ownEvent(eventId);
  if (!found) redirect("/events");
  const { data: drafts } = await found.supabase
    .from("posts")
    .select("id, scheduled_at, campaign_step, media(id), post_variants(id)")
    .eq("event_id", eventId)
    .eq("status", "draft")
    .is("deleted_at", null);
  const ready = (drafts ?? []).filter((p) => !blocker(p));
  if (ready.length)
    await createAdminClient()
      .from("posts")
      .update({ status: "scheduled", updated_at: new Date().toISOString() })
      .in(
        "id",
        ready.map((p) => p.id),
      )
      .eq("status", "draft");
  const skipped = (drafts ?? []).length - ready.length;
  back(
    eventId,
    ready.length === 0
      ? "Nothing was ready to schedule. Check the notes on each post."
      : `Scheduled ${ready.length} post${ready.length === 1 ? "" : "s"}.${skipped ? ` ${skipped} still need${skipped === 1 ? "s" : ""} attention.` : ""}`,
  );
}

/** Deletes the event and its posts that haven't gone out. Published posts stay on Instagram and in Home. */
export async function deleteEvent(formData: FormData) {
  const found = await ownEvent(String(formData.get("event_id") || ""));
  if (!found) redirect("/events");
  const admin = createAdminClient();
  await admin.from("posts").delete().eq("event_id", found.event.id).in("status", ["draft", "scheduled"]);
  await found.supabase.from("events").delete().eq("id", found.event.id);
  if (found.event.flyer_path) {
    const { data: used } = await admin.from("media").select("id").eq("storage_path", found.event.flyer_path).limit(1);
    if (!used?.length) await admin.storage.from("media").remove([found.event.flyer_path]);
  }
  revalidatePath("/events");
  revalidatePath("/home");
  redirect("/events?msg=deleted");
}
