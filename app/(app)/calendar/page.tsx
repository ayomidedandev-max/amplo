import { ChevronLeft, ChevronRight, Clock, PartyPopper, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { PlatformBadge } from "@/components/account-avatar";
import {
  addDays,
  dayTitle,
  isDay,
  isMonth,
  monthBounds,
  monthGrid,
  monthTitle,
  shiftMonth,
  toUTC,
} from "@/lib/calendar";
import { localParts, nowMs } from "@/lib/local-time";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Calendar" };

type Item = {
  kind: "post" | "event";
  id: string;
  date: string;
  time: string; // "HH:mm"
  title: string;
  status: "scheduled" | "posted" | "draft" | "failed" | "event";
  thumb?: { url: string; video: boolean };
  platforms: string[];
  href: string;
  editable: boolean;
};

const STATUS_TEXT: Record<Item["status"], string> = {
  scheduled: "Scheduled",
  posted: "Posted",
  draft: "Draft",
  failed: "Didn't go out",
  event: "Event",
};

const timeLabel = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/** Compact time for the little chips: "9a", "2:18p". */
const shortTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "a" : "p"}`;
};

export default async function Calendar({ searchParams }: PageProps<"/calendar">) {
  const params = await searchParams;
  const { org } = await requireWorkspace();
  const tz = org.timezone;
  const today = localParts(new Date(nowMs()), tz).date;
  const month = isMonth(params.month) ? params.month : today.slice(0, 7);
  const weeks = monthGrid(month);
  const { first } = monthBounds(month);
  const selected = isDay(params.day) ? params.day : today.slice(0, 7) === month ? today : first;

  // Everything on the visible grid, with a day of margin either side for time zones.
  const from = new Date(toUTC(weeks[0][0]).getTime() - 86400000).toISOString();
  const to = new Date(toUTC(weeks[weeks.length - 1][6]).getTime() + 2 * 86400000).toISOString();

  const supabase = await createClient();
  const [{ data: posts }, { data: events }, { data: accounts }] = await Promise.all([
    supabase
      .from("posts")
      .select(
        "id, caption, status, scheduled_at, published_at, event_id, post_variants(social_account_id), media(public_url, position, kind)",
      )
      .eq("organization_id", org.id)
      .is("deleted_at", null)
      .is("archived_at", null)
      .is("parent_post_id", null)
      .or(`and(scheduled_at.gte.${from},scheduled_at.lt.${to}),and(published_at.gte.${from},published_at.lt.${to})`),
    supabase
      .from("events")
      .select("id, name, starts_at")
      .eq("organization_id", org.id)
      .gte("starts_at", from)
      .lt("starts_at", to),
    supabase.from("social_account_summaries").select("id, platform").eq("organization_id", org.id),
  ]);
  const platformOf = new Map((accounts ?? []).map((a) => [a.id as string, a.platform as string]));

  const items: Item[] = [];
  for (const p of posts ?? []) {
    const done = p.status === "published" || p.status === "partially_published";
    const at = done ? (p.published_at ?? p.scheduled_at) : p.scheduled_at;
    if (!at) continue;
    const { date, time } = localParts(at, tz);
    const media = ((p.media ?? []) as { public_url: string; position: number; kind?: string }[]).sort(
      (a, b) => a.position - b.position,
    )[0];
    const status: Item["status"] = done
      ? "posted"
      : p.status === "draft"
        ? "draft"
        : p.status === "failed"
          ? "failed"
          : "scheduled";
    items.push({
      kind: "post",
      id: p.id,
      date,
      time,
      title: (p.caption as string)?.trim() || "No caption",
      status,
      thumb: media ? { url: media.public_url, video: media.kind === "video" } : undefined,
      platforms: Array.from(
        new Set(
          ((p.post_variants ?? []) as { social_account_id: string }[])
            .map((v) => platformOf.get(v.social_account_id))
            .filter((x): x is string => !!x),
        ),
      ),
      href:
        status === "scheduled" || status === "draft"
          ? `/compose?edit=${p.id}`
          : p.event_id
            ? `/events/${p.event_id}`
            : "/home",
      editable: status === "scheduled" || status === "draft",
    });
  }
  for (const e of events ?? []) {
    const { date, time } = localParts(e.starts_at, tz);
    items.push({
      kind: "event",
      id: e.id,
      date,
      time,
      title: e.name,
      status: "event",
      platforms: [],
      href: `/events/${e.id}`,
      editable: false,
    });
  }
  items.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const byDay = new Map<string, Item[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);

  const dayItems = byDay.get(selected) ?? [];
  const inMonth = (d: string) => d.slice(0, 7) === month;
  const counts = {
    scheduled: items.filter((i) => inMonth(i.date) && i.status === "scheduled").length,
    posted: items.filter((i) => inMonth(i.date) && i.status === "posted").length,
    draft: items.filter((i) => inMonth(i.date) && i.status === "draft").length,
  };
  const link = (q: { month?: string; day?: string }) => {
    const sp = new URLSearchParams();
    sp.set("month", q.month ?? month);
    if (q.day) sp.set("day", q.day);
    return `/calendar?${sp.toString()}`;
  };
  const canPlan = selected >= today;

  return (
    <div className="page calendar-page">
      <header className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <h1>Calendar</h1>
          <p className="muted">
            {counts.scheduled} scheduled · {counts.posted} posted · {counts.draft} draft
            {counts.draft === 1 ? "" : "s"} this month
          </p>
        </div>
        <Link href={`/compose?date=${selected >= today ? selected : today}`} className="button desktop-only">
          <Plus aria-hidden="true" /> New post
        </Link>
      </header>

      <div className="cal-layout">
        <section className="card cal-card">
          <div className="cal-head">
            <Link
              href={link({ month: shiftMonth(month, -1) })}
              className="button ghost small cal-nav"
              aria-label="Previous month"
            >
              <ChevronLeft aria-hidden="true" />
            </Link>
            <h2 className="cal-title">{monthTitle(month)}</h2>
            <Link
              href={link({ month: shiftMonth(month, 1) })}
              className="button ghost small cal-nav"
              aria-label="Next month"
            >
              <ChevronRight aria-hidden="true" />
            </Link>
            {(month !== today.slice(0, 7) || selected !== today) && (
              <Link href={link({ month: today.slice(0, 7), day: today })} className="button secondary small cal-today">
                Today
              </Link>
            )}
          </div>

          <div className="cal-grid" role="grid" aria-label={monthTitle(month)}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="cal-dow" role="columnheader">
                {d}
              </div>
            ))}
            {weeks.flat().map((d) => {
              const list = byDay.get(d) ?? [];
              const classes = [
                "cal-day",
                inMonth(d) ? "" : "other",
                d === today ? "today" : "",
                d === selected ? "selected" : "",
                d < today ? "past" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <Link
                  key={d}
                  href={link({ month: inMonth(d) ? month : d.slice(0, 7), day: d })}
                  className={classes}
                  role="gridcell"
                  aria-selected={d === selected}
                  aria-label={`${dayTitle(d)}${list.length ? `, ${list.length} item${list.length === 1 ? "" : "s"}` : ""}`}
                  scroll={false}
                >
                  <span className="cal-num">{toUTC(d).getUTCDate()}</span>
                  {/* phones: dots; desktop: little chips */}
                  <span className="cal-dots" aria-hidden="true">
                    {list.slice(0, 4).map((it) => (
                      <span key={it.kind + it.id} className={`cal-dot ${it.status}`} />
                    ))}
                  </span>
                  <span className="cal-chips" aria-hidden="true">
                    {list.slice(0, 3).map((it) => (
                      <span key={it.kind + it.id} className={`cal-chip ${it.status}`}>
                        <b>{it.kind === "event" ? "Event" : shortTime(it.time)}</b>
                        {it.title}
                      </span>
                    ))}
                    {list.length > 3 && <span className="cal-more">+{list.length - 3} more</span>}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="cal-legend" aria-hidden="true">
            <span>
              <i className="cal-dot scheduled" /> Scheduled
            </span>
            <span>
              <i className="cal-dot posted" /> Posted
            </span>
            <span>
              <i className="cal-dot draft" /> Draft
            </span>
            <span>
              <i className="cal-dot event" /> Event
            </span>
          </div>
        </section>

        <section className="card cal-agenda" aria-live="polite">
          <div className="card-head">
            <div className="stack-sm" style={{ gap: 2 }}>
              <h2>{selected === today ? "Today" : selected === addDays(today, 1) ? "Tomorrow" : dayTitle(selected)}</h2>
              {(selected === today || selected === addDays(today, 1)) && (
                <span className="small muted">{dayTitle(selected)}</span>
              )}
            </div>
          </div>
          {dayItems.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              {canPlan ? "A free day. Plan something your audience will love." : "Nothing went out this day."}
            </p>
          ) : (
            <ul className="cal-list">
              {dayItems.map((it) => (
                <li key={it.kind + it.id}>
                  <Link href={it.href} className={`cal-item ${it.status}`}>
                    <span className="cal-time">{timeLabel(it.time)}</span>
                    {it.kind === "event" ? (
                      <span className="cal-thumb event" aria-hidden="true">
                        <PartyPopper />
                      </span>
                    ) : it.thumb ? (
                      it.thumb.video ? (
                        <video
                          className="cal-thumb"
                          src={`${it.thumb.url}#t=0.5`}
                          muted
                          playsInline
                          preload="metadata"
                          aria-hidden="true"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="cal-thumb" src={it.thumb.url} alt="" />
                      )
                    ) : (
                      <span className="cal-thumb" aria-hidden="true" />
                    )}
                    <span className="cal-item-body">
                      <span className="cal-item-title">{it.title}</span>
                      <span className="cal-item-meta">
                        <span className={`pill cal-pill ${it.status}`}>{STATUS_TEXT[it.status]}</span>
                        {it.platforms.map((pl) => (
                          <PlatformBadge key={pl} platform={pl} size={16} />
                        ))}
                      </span>
                    </span>
                    {it.editable && <Pencil className="cal-edit" aria-label="Edit" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {canPlan && (
            <Link href={`/compose?date=${selected}`} className="button secondary cal-plan">
              <Clock aria-hidden="true" /> Plan a post for{" "}
              {selected === today
                ? "today"
                : selected === addDays(today, 1)
                  ? "tomorrow"
                  : toUTC(selected).toLocaleDateString("en-GB", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
            </Link>
          )}
        </section>
      </div>
    </div>
  );
}
