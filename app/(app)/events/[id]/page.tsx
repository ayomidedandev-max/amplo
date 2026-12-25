import { SwipeHint, SwipeRow } from "@/components/swipe-row";
import { ArrowLeft, Check, Clock, ExternalLink, MessageCircle, Pencil, Plus, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { STEP_LABEL, type CampaignStep } from "@/lib/campaign";
import { localParts, nowMs } from "@/lib/local-time";
import { createClient } from "@/lib/supabase/server";
import { formatInZone } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";
import { deleteEvent, removeStep, scheduleAll, scheduleStep, unscheduleStep, updateEvent } from "../actions";
import { EventFields } from "../event-fields";
import { HypePlan, type HypeRow } from "./hype-plan";
import { aiCaptionsOn } from "@/lib/config";

// Planning with AI can take up to a couple of minutes.
export const maxDuration = 120;

export const metadata = { title: "Event" };

type Post = {
  id: string;
  caption: string;
  status: string;
  scheduled_at: string | null;
  published_at: string | null;
  campaign_step: string | null;
  deleted_at: string | null;
  media: { public_url: string; position: number; kind?: string }[];
  post_variants: { permalink: string | null }[];
};

const ORDER: CampaignStep[] = ["announcement", "one_week", "three_days", "day_of", "recap"];

export default async function EventPage({ params, searchParams }: PageProps<"/events/[id]">) {
  const { id } = await params;
  const { msg } = await searchParams;
  const { org } = await requireWorkspace();
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, name, starts_at, venue, description, flyer_url, audience, goal, vibe, assets, plan_trends")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!event) notFound();
  const { data } = await supabase
    .from("posts")
    .select(
      "id, caption, status, scheduled_at, published_at, campaign_step, deleted_at, media(public_url, position, kind), post_variants(permalink)",
    )
    .eq("event_id", id)
    .is("deleted_at", null);
  const posts = ((data ?? []) as Post[]).sort(
    (a, b) =>
      ORDER.indexOf(a.campaign_step as CampaignStep) - ORDER.indexOf(b.campaign_step as CampaignStep) ||
      (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""),
  );
  const { data: hypeData } = await supabase
    .from("hype_items")
    .select("id, planned_for, platform, format, title, idea, visual, caption, purpose, hashtags, status, post_id")
    .eq("event_id", id)
    .order("planned_for");
  const hype = (hypeData ?? []) as (HypeRow & { post_id: string | null })[];
  const hypeTitle = new Map(hype.filter((h) => h.post_id).map((h) => [h.post_id as string, h.title]));
  const tz = org.timezone;
  const soon = nowMs() + 2 * 60 * 1000;
  const note = (p: Post) => {
    if (p.status !== "draft") return null;
    if (p.media.length === 0)
      return p.campaign_step === "recap" ? "Add photos from the event, then schedule." : "Needs a photo.";
    if (!p.scheduled_at || new Date(p.scheduled_at).getTime() < soon)
      return "This time has passed. Edit to pick a new one.";
    return null;
  };
  const readyDrafts = posts.filter((p) => p.status === "draft" && !note(p)).length;
  const start = localParts(event.starts_at, tz);
  const message =
    msg === "created"
      ? "Event created. Add your first post below, or let Campaign Studio+ plan them for you."
      : msg === "draft"
        ? "Draft saved to this event."
        : msg;

  return (
    <div className="page">
      <Link href="/events" className="button ghost small" style={{ justifySelf: "start" }}>
        <ArrowLeft aria-hidden="true" /> Events
      </Link>
      <header className="page-head">
        <div className="row-start" style={{ gap: 16, alignItems: "center" }}>
          {event.flyer_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.flyer_url} alt="Event flyer" className="event-thumb" style={{ width: 72, height: 72 }} />
          )}
          <div>
            <h1>{event.name}</h1>
            <p className="muted">
              {formatInZone(event.starts_at, tz)}
              {event.venue ? ` · ${event.venue}` : ""}
            </p>
          </div>
        </div>
        {readyDrafts > 0 && (
          <form action={scheduleAll}>
            <input type="hidden" name="event_id" value={event.id} />
            <button type="submit">
              Schedule {readyDrafts === 1 ? "the ready post" : `all ${readyDrafts} ready posts`}{" "}
              <Clock aria-hidden="true" />
            </button>
          </form>
        )}
      </header>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}

      <HypePlan eventId={event.id} items={hype} trends={event.plan_trends} enabled={aiCaptionsOn()} timeZone={tz} />

      <section className="card stack-sm">
        <div className="card-head">
          <h2>Posts</h2>
          <Link href={`/compose?event=${event.id}`} className="button secondary small">
            Add a post <Plus aria-hidden="true" />
          </Link>
        </div>
        {posts.length === 0 ? (
          <p className="small muted">No posts for this event yet. Add one, and it shows up on your calendar too.</p>
        ) : (
          <ol className="campaign-steps">
            {posts.map((p, i) => {
              const done = p.status === "published" || p.status === "partially_published";
              const link = p.post_variants.find((v) => v.permalink)?.permalink;
              const cover = [...p.media].sort((a, b) => a.position - b.position)[0];
              const problem = note(p);
              const editable = p.status === "draft" || p.status === "scheduled";
              const when = done ? p.published_at : p.scheduled_at;
              const row = (
                <>
                  <span className={`step-dot ${done ? "published" : p.status}`} aria-hidden="true">
                    {done ? <Check /> : i + 1}
                  </span>
                  <div className="step-body">
                    <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
                      <div className="item-body">
                        <b>{STEP_LABEL[p.campaign_step as CampaignStep] ?? hypeTitle.get(p.id) ?? "Post"}</b>
                        <span className="small muted">
                          {when ? formatInZone(when, tz) : "No time set"} ·{" "}
                          {done
                            ? "Posted"
                            : p.status === "scheduled"
                              ? "Scheduled"
                              : p.status === "draft"
                                ? "Draft"
                                : p.status === "failed"
                                  ? "Failed"
                                  : "Posting…"}
                        </span>
                      </div>
                      {cover &&
                        (cover.kind === "video" ? (
                          <video
                            className="step-thumb"
                            src={`${cover.public_url}#t=0.5`}
                            muted
                            playsInline
                            preload="metadata"
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="step-thumb" src={cover.public_url} alt="" />
                        ))}
                    </div>
                    <p className="step-caption">{p.caption}</p>
                    {problem && (
                      <p className="small" style={{ color: "var(--warn)" }}>
                        {problem}
                      </p>
                    )}
                    <div className="step-actions">
                      {editable && (
                        <Link href={`/compose?edit=${p.id}`} className="button secondary small">
                          Edit <Pencil aria-hidden="true" />
                        </Link>
                      )}
                      {p.status === "draft" && !problem && (
                        <form action={scheduleStep}>
                          <input type="hidden" name="event_id" value={event.id} />
                          <input type="hidden" name="post_id" value={p.id} />
                          <button type="submit" className="small">
                            Schedule <Send aria-hidden="true" />
                          </button>
                        </form>
                      )}
                      {p.status === "scheduled" && (
                        <form action={unscheduleStep}>
                          <input type="hidden" name="event_id" value={event.id} />
                          <input type="hidden" name="post_id" value={p.id} />
                          <button type="submit" className="ghost small">
                            Unschedule <Undo2 aria-hidden="true" />
                          </button>
                        </form>
                      )}
                      {done && (
                        <Link href={`/share/${p.id}`} className="button secondary small">
                          WhatsApp <MessageCircle aria-hidden="true" />
                        </Link>
                      )}
                      {link && (
                        <a href={link} target="_blank" rel="noreferrer" className="button ghost small">
                          View post <ExternalLink aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </>
              );
              return editable ? (
                <SwipeRow
                  key={p.id}
                  action={removeStep}
                  fields={{ event_id: event.id, post_id: p.id }}
                  label="Remove this post"
                >
                  {row}
                </SwipeRow>
              ) : (
                <li key={p.id}>{row}</li>
              );
            })}
          </ol>
        )}
        {posts.some((p) => p.status === "draft" || p.status === "scheduled") && (
          <SwipeHint>Swipe right on a post to remove it.</SwipeHint>
        )}
      </section>

      <details className="card fold">
        <summary>
          <h2>Edit event details</h2>
        </summary>
        <form action={updateEvent} className="stack" style={{ marginTop: 12, maxWidth: 620 }}>
          <input type="hidden" name="event_id" value={event.id} />
          <EventFields
            minDate={localParts(new Date(), tz).date}
            defaults={{
              name: event.name,
              date: start.date,
              time: start.time,
              venue: event.venue ?? "",
              description: event.description ?? "",
              audience: event.audience ?? "",
              goal: event.goal ?? "",
              vibe: event.vibe ?? "",
              assets: event.assets ?? "",
            }}
          />
          <p className="small muted">
            Changing the date moves every post that hasn&apos;t gone out yet by the same amount. Captions you
            haven&apos;t edited are updated too.
          </p>
          <button type="submit" className="secondary" style={{ justifySelf: "start" }}>
            Save changes
          </button>
        </form>
      </details>

      <form action={deleteEvent}>
        <input type="hidden" name="event_id" value={event.id} />
        <button type="submit" className="danger small">
          Delete event <Trash2 aria-hidden="true" />
        </button>
        <p className="small muted" style={{ marginTop: 6 }}>
          Removes its drafts and scheduled posts. Anything already posted stays up on your accounts.
        </p>
      </form>
    </div>
  );
}
