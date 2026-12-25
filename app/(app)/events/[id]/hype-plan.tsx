import { CalendarPlus } from "lucide-react";
import { SwipeHint, SwipeRow } from "@/components/swipe-row";
import { FORMAT_LABEL, postSize } from "@/lib/hype";
import { PLATFORM_NAME } from "@/lib/platforms";
import { formatInZone } from "@/lib/time";
import { addAllHype, addHypeItem, dismissHypeItem } from "../hype-actions";
import { HypeButton } from "./hype-button";

export type HypeRow = {
  id: string;
  planned_for: string;
  platform: string;
  format: string;
  title: string;
  idea: string;
  visual: string | null;
  caption: string | null;
  purpose: string | null;
  hashtags: string[] | null;
  status: string;
};

/** The Campaign Studio+: AI-planned content ideas for the event, each one can go on the calendar as a draft. */
export function HypePlan({
  eventId,
  items,
  trends,
  enabled,
  timeZone,
}: {
  eventId: string;
  items: HypeRow[];
  trends: string | null;
  enabled: boolean;
  timeZone: string;
}) {
  const ideas = items.filter((i) => i.status === "idea");
  return (
    <section className="card stack hype" id="hype">
      <div className="card-head">
        <h2>Campaign Studio+</h2>
        {items.length > 0 && <span className="pill">{items.length} ideas</span>}
      </div>

      {items.length === 0 ? (
        <>
          <p className="muted">
            Not sure what to post? Amplo plans your content from now until after the event: Reels, graphics, polls and
            more, with what to film or design and a caption for each.
          </p>
          <HypeButton eventId={eventId} enabled={enabled} label="Plan my content" />
        </>
      ) : (
        <>
          {trends && (
            <p className="small hype-trends">
              <b>Trends used:</b> {trends}
            </p>
          )}
          <ol className="hype-list">
            {items.map((it) => {
              const row = (
                <>
                  <div className="hype-when small muted">{formatInZone(it.planned_for, timeZone)}</div>
                  <div className="hype-tags">
                    <span className="hype-tag format">{FORMAT_LABEL[it.format] ?? it.format}</span>
                    <span className="hype-tag">
                      {it.platform === "any" ? "All accounts" : PLATFORM_NAME[it.platform]}
                    </span>
                    {it.purpose && <span className="hype-tag soft">{it.purpose}</span>}
                  </div>
                  <b className="hype-title">{it.title}</b>
                  <p className="hype-idea">{it.idea}</p>
                  {it.visual && (
                    <p className="small hype-visual">
                      <b>What to make:</b> {it.visual}
                    </p>
                  )}
                  <p className="small hype-size">
                    <b>Size:</b> {postSize(it.format, it.platform)}
                  </p>
                  {it.hashtags && it.hashtags.length > 0 && (
                    <p className="small hype-tags-line">{it.hashtags.join(" ")}</p>
                  )}
                  {it.caption && (
                    <details className="hype-caption">
                      <summary className="small">Draft caption</summary>
                      <p className="small">{it.caption}</p>
                    </details>
                  )}
                  <div className="step-actions">
                    {it.status === "added" ? (
                      <span className="small hype-added">On your calendar as a draft</span>
                    ) : (
                      <>
                        <form action={addHypeItem}>
                          <input type="hidden" name="event_id" value={eventId} />
                          <input type="hidden" name="item_id" value={it.id} />
                          <button type="submit" className="secondary small">
                            Add to calendar <CalendarPlus aria-hidden="true" />
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                </>
              );
              return it.status === "added" ? (
                <li key={it.id} className="hype-item added">
                  {row}
                </li>
              ) : (
                <SwipeRow
                  key={it.id}
                  bodyClassName="hype-item"
                  action={dismissHypeItem}
                  fields={{ event_id: eventId, item_id: it.id }}
                  label="Remove this idea"
                >
                  {row}
                </SwipeRow>
              );
            })}
          </ol>
          {ideas.length > 0 && <SwipeHint>Swipe right on an idea to remove it.</SwipeHint>}
          <div className="hype-footer">
            {ideas.length > 1 && (
              <form action={addAllHype}>
                <input type="hidden" name="event_id" value={eventId} />
                <button type="submit" className="small">
                  Add all {ideas.length} to calendar <CalendarPlus aria-hidden="true" />
                </button>
              </form>
            )}
            <HypeButton eventId={eventId} enabled={enabled} label="Plan again" />
          </div>
          <p className="small muted">
            Planning again replaces ideas you haven&apos;t added. Ones already on your calendar stay.
          </p>
        </>
      )}
    </section>
  );
}
