// Event campaigns: one event becomes a short run of draft posts the team can review and schedule.
import "server-only";
import { captionFor, planCampaign, type CampaignStep } from "@/lib/campaign";
import { createAdminClient } from "@/lib/supabase/admin";

export type EventRow = {
  id: string;
  organization_id: string;
  name: string;
  starts_at: string;
  venue: string | null;
  description: string | null;
  flyer_path: string | null;
  flyer_url: string | null;
  flyer_width: number | null;
  flyer_height: number | null;
};

export const asInfo = (e: Pick<EventRow, "name" | "starts_at" | "venue" | "description">) => ({
  name: e.name,
  startsAt: new Date(e.starts_at),
  venue: e.venue,
  description: e.description,
});

/** Creates the planned posts as drafts (flyer attached, recap left without photos). */
export async function createCampaignPosts(opts: {
  event: EventRow;
  userId: string;
  timeZone: string;
  accountIds: string[];
  insertPost: (row: Record<string, unknown>) => Promise<string | null>;
}) {
  const { event, userId, timeZone, accountIds, insertPost } = opts;
  const admin = createAdminClient();
  const plan = planCampaign(asInfo(event), timeZone);
  for (const step of plan) {
    const postId = await insertPost({
      organization_id: event.organization_id,
      created_by: userId,
      caption: step.caption,
      status: "draft",
      scheduled_at: step.at.toISOString(),
      event_id: event.id,
      campaign_step: step.step,
    });
    if (!postId) continue;
    if (!step.needsPhotos && event.flyer_path && event.flyer_url) {
      await admin.from("media").insert({
        organization_id: event.organization_id,
        post_id: postId,
        storage_path: event.flyer_path,
        public_url: event.flyer_url,
        mime_type: "image/jpeg",
        width: event.flyer_width,
        height: event.flyer_height,
        bytes: 0,
        position: 0,
        created_by: userId,
      });
    }
    if (accountIds.length)
      await admin
        .from("post_variants")
        .insert(accountIds.map((id) => ({ post_id: postId, social_account_id: id, status: "pending" })));
  }
  return plan.length;
}

/**
 * After an event's details change: move every not-yet-published post by the same amount,
 * and refresh captions nobody has edited. A scheduled post whose new time has passed goes back to draft.
 */
export async function applyEventChange(before: EventRow, after: EventRow, timeZone: string) {
  const admin = createAdminClient();
  const shift = new Date(after.starts_at).getTime() - new Date(before.starts_at).getTime();
  const { data: posts } = await admin
    .from("posts")
    .select("id, caption, status, scheduled_at, campaign_step")
    .eq("event_id", after.id)
    .in("status", ["draft", "scheduled"])
    .is("deleted_at", null);
  const soon = Date.now() + 2 * 60 * 1000;
  if (shift !== 0) {
    const { data: ideas } = await admin
      .from("hype_items")
      .select("id, planned_for")
      .eq("event_id", after.id)
      .eq("status", "idea");
    for (const i of ideas ?? [])
      await admin
        .from("hype_items")
        .update({ planned_for: new Date(new Date(i.planned_for).getTime() + shift).toISOString() })
        .eq("id", i.id);
  }
  for (const p of posts ?? []) {
    const step = p.campaign_step as CampaignStep | null;
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (p.scheduled_at && shift !== 0) {
      const at = new Date(new Date(p.scheduled_at).getTime() + shift);
      update.scheduled_at = at.toISOString();
      if (p.status === "scheduled" && at.getTime() < soon) update.status = "draft";
    }
    if (step && p.caption === captionFor(step, asInfo(before), timeZone)) {
      update.caption = captionFor(step, asInfo(after), timeZone);
    }
    // Only touch it if it hasn't started publishing in the meantime.
    await admin.from("posts").update(update).eq("id", p.id).in("status", ["draft", "scheduled"]);
  }
}
