import { countdownLabel } from "@/lib/countdown";
import { EmptyState } from "@/components/shapes";
import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { localParts, nowMs } from "@/lib/local-time";
import { aiCaptionsOn } from "@/lib/config";
import { StudioLauncher } from "./studio-launcher";
import { createClient } from "@/lib/supabase/server";
import { formatInZone } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";
import { EventThumb } from "./event-date";

export const metadata = { title: "Events" };
// Campaign Studio+ plans from this page, which can take up to a couple of minutes.
export const maxDuration = 120;

type Row = {
  id: string;
  name: string;
  starts_at: string;
  venue: string | null;
  flyer_url: string | null;
  posts: { status: string; deleted_at: string | null }[];
};

export default async function Events({ searchParams }: PageProps<"/events">) {
  const { msg } = await searchParams;
  const { org } = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("id, name, starts_at, venue, flyer_url, posts(status, deleted_at)")
    .eq("organization_id", org.id)
    .order("starts_at");
  const rows = (data ?? []) as Row[];
  const dayAgo = nowMs() - 2 * 86400000; // keep an event "upcoming" until its recap is due
  const upcoming = rows.filter((e) => new Date(e.starts_at).getTime() >= dayAgo);
  const past = rows.filter((e) => new Date(e.starts_at).getTime() < dayAgo).reverse();

  const card = (e: Row) => {
    const live = e.posts.filter((p) => !p.deleted_at);
    const drafts = live.filter((p) => p.status === "draft").length;
    const scheduled = live.filter((p) => p.status === "scheduled").length;
    const out = live.filter((p) => ["published", "partially_published"].includes(p.status)).length;
    return (
      <li key={e.id}>
        <Link href={`/events/${e.id}`} className="event-card">
          <EventThumb startsAt={e.starts_at} timeZone={org.timezone} flyerUrl={e.flyer_url} />
          <span className="item-body">
            <b>{e.name}</b>
            {countdownLabel(e.starts_at) && <span className="pill countdown">{countdownLabel(e.starts_at)}</span>}
            <span className="small muted">
              {formatInZone(e.starts_at, org.timezone)}
              {e.venue ? ` · ${e.venue}` : ""}
            </span>
            <span className="small muted">
              {[
                out && `${out} posted`,
                scheduled && `${scheduled} scheduled`,
                drafts && `${drafts} draft${drafts === 1 ? "" : "s"}`,
              ]
                .filter(Boolean)
                .join(" · ") || "No posts"}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="muted" />
        </Link>
      </li>
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Events</h1>
          <p className="muted">Keep every event and its posts in one place.</p>
        </div>
        <Link href="/events/new" className="button">
          New event <Plus aria-hidden="true" />
        </Link>
      </header>
      {msg === "deleted" && <p className="notice">Event deleted. Anything already posted is still on Instagram.</p>}

      <StudioLauncher enabled={aiCaptionsOn()} minDate={localParts(new Date(), org.timezone).date} />

      <section className="card stack-sm">
        <h2>Upcoming</h2>
        {upcoming.length ? (
          <ul className="list">{upcoming.map(card)}</ul>
        ) : (
          <EmptyState tone="coral">
            No events coming up. Create one yourself, or let Campaign Studio+ plan it with you.
          </EmptyState>
        )}
      </section>
      {past.length > 0 && (
        <section className="card stack-sm">
          <h2>Past</h2>
          <ul className="list">{past.map(card)}</ul>
        </section>
      )}
    </div>
  );
}
