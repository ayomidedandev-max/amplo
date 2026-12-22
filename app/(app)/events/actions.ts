"use server";

import { plainMessage } from "@/lib/plain-errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { STEP_LABEL, type CampaignStep } from "@/lib/campaign";
import { applyEventChange, type EventRow } from "@/lib/events";
import { deleteOriginal, downloadOriginal, prepareForInstagram, storePublicJpeg } from "@/lib/media";
import { blockedBy, roomFor } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { readDetails } from "@/lib/event-details";
import { requireWorkspace } from "@/lib/workspace";

const EVENT_COLS =
  "id, organization_id, name, starts_at, venue, description, flyer_path, flyer_url, flyer_width, flyer_height";

export type EventFormState = { status: "idle" } | { status: "error"; message: string };

export async function createEvent(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const { user, org } = await requireWorkspace();
  const details = readDetails(formData, org.timezone);
  if ("error" in details) return { status: "error", message: details.error! };
  const full = details.startsAt > new Date() ? await blockedBy("events", org.id) : null;
  if (full) return { status: "error", message: full };
  const flyerRef = String(formData.get("flyer") || "");

  // The flyer is kept whole (never cropped) and stored once; every post shares it.
  let flyer: { path: string; publicUrl: string; width: number; height: number } | null = null;
  if (flyerRef) {
    try {
      const prepared = await prepareForInstagram(await downloadOriginal(org.id, flyerRef), "fit");
      const saved = await storePublicJpeg(org.id, prepared.buffer);
      flyer = { ...saved, width: prepared.width, height: prepared.height };
      await deleteOriginal(flyerRef);
    } catch (err) {
      return { status: "error", message: plainMessage(err, "Couldn't process the flyer. Try another picture.") };
    }
  }

  const { data: event, error } = await createAdminClient()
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

  // A custom event starts empty: posts are added from its page (or planned with Campaign Studio+).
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
  // Moving a past event into the future makes it an upcoming one again.
  if (new Date(found.event.starts_at) <= new Date() && d.startsAt > new Date()) {
    const full = await blockedBy("events", found.org.id);
    if (full) back(found.event.id, full);
  }
  const { data: after } = await createAdminClient()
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
    .eq("organization_id", found.org.id)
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
  const full = post.status === "draft" ? await blockedBy("scheduled", found!.org.id) : null;
  if (full) back(eventId, full);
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
  const allReady = (drafts ?? [])
    .filter((p) => !blocker(p))
    .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
  // The plan may only have room for some of them: the soonest go first.
  const room = await roomFor("scheduled", found.org.id);
  const ready = allReady.slice(0, Math.min(allReady.length, room.left));
  if (allReady.length && !ready.length) back(eventId, room.message);
  const overLimit = allReady.length - ready.length;
  if (ready.length)
    await createAdminClient()
      .from("posts")
      .update({ status: "scheduled", updated_at: new Date().toISOString() })
      .in(
        "id",
        ready.map((p) => p.id),
      )
      .eq("status", "draft");
  const skipped = (drafts ?? []).length - allReady.length;
  back(
    eventId,
    ready.length === 0
      ? "Nothing was ready to schedule. Check the notes on each post."
      : `Scheduled ${ready.length} post${ready.length === 1 ? "" : "s"}.${skipped ? ` ${skipped} still need${skipped === 1 ? "s" : ""} attention.` : ""}${overLimit ? ` ${overLimit} didn't fit. ${room.message}` : ""}`,
  );
}

/** Deletes the event and its posts that haven't gone out. Published posts stay on Instagram and in Home. */
export async function deleteEvent(formData: FormData) {
  const found = await ownEvent(String(formData.get("event_id") || ""));
  if (!found) redirect("/events");
  const admin = createAdminClient();
  await admin.from("posts").delete().eq("event_id", found.event.id).in("status", ["draft", "scheduled"]);
  await admin.from("events").delete().eq("id", found.event.id).eq("organization_id", found.org.id);
  // Only ever delete files from this workspace's own folder.
  if (found.event.flyer_path?.startsWith(`${found.org.id}/`)) {
    const { data: used } = await admin.from("media").select("id").eq("storage_path", found.event.flyer_path).limit(1);
    if (!used?.length) await admin.storage.from("media").remove([found.event.flyer_path]);
  }
  revalidatePath("/events");
  revalidatePath("/home");
  redirect("/events?msg=deleted");
}
