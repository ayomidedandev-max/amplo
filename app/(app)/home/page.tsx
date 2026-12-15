import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  ExternalLink,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatInZone } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";
import { EventThumb } from "../events/event-date";
import {
  archivePost,
  cancelScheduledPost,
  deletePost,
  deletePostNow,
  postAgain,
  restorePost,
  unarchivePost,
} from "./actions";

export const metadata = { title: "Home" };
// "Post again" publishes right away and waits for Instagram.
export const maxDuration = 60;

type Variant = {
  social_account_id: string;
  status: string;
  permalink: string | null;
  error: string | null;
  removed_on_platform_at: string | null;
};
type Post = {
  id: string;
  caption: string;
  status: string;
  created_at: string;
  published_at: string | null;
  scheduled_at: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_reason: string | null;
  post_variants: Variant[];
  media: { public_url: string; position: number }[];
};

const STATUS_LABEL: Record<string, string> = {
  published: "Published",
  partially_published: "Partly published",
  failed: "Failed",
  publishing: "Publishing",
  scheduled: "Scheduled",
  draft: "Draft",
};

function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
}

function greeting(timeZone: string) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()),
  );
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function dayAndTime(iso: string, timeZone: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone });
  return { day, time };
}

export default async function Home({ searchParams }: PageProps<"/home">) {
  const params = await searchParams;
  const connected = typeof params.connected === "string" ? params.connected : null;
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const select =
    "id, caption, status, created_at, published_at, scheduled_at, archived_at, deleted_at, deleted_reason, post_variants(social_account_id, status, permalink, error, removed_on_platform_at), media(public_url, position)";
  const weekAgo = daysAgoIso(7);

  const [
    { data: accounts },
    { data: upcoming },
    { data: recent },
    { data: failed },
    { data: archived },
    { data: deleted },
    { data: nextEvents },
  ] = await Promise.all([
    supabase
      .from("social_account_summaries")
      .select("id, platform, username, status")
      .eq("organization_id", org.id)
      .order("created_at"),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .eq("status", "scheduled")
      .is("deleted_at", null)
      .order("scheduled_at")
      .limit(10),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .in("status", ["published", "partially_published", "publishing"])
      .is("archived_at", null)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .in("status", ["failed", "partially_published"])
      .is("deleted_at", null)
      .is("archived_at", null)
      .gte("updated_at", weekAgo)
      .order("updated_at", { ascending: false })
      .limit(5),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .not("archived_at", "is", null)
      .is("deleted_at", null)
      .order("archived_at", { ascending: false })
      .limit(20),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false })
      .limit(20),
    supabase
      .from("events")
      .select("id, name, starts_at, venue, flyer_url, posts(status, deleted_at)")
      .eq("organization_id", org.id)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(1),
  ]);
  const nextEvent = nextEvents?.[0] as
    | {
        id: string;
        name: string;
        starts_at: string;
        venue: string | null;
        flyer_url: string | null;
        posts: { status: string; deleted_at: string | null }[];
      }
    | undefined;
  const nextDrafts = nextEvent?.posts.filter((p) => p.status === "draft" && !p.deleted_at).length ?? 0;

  const usernames = new Map(
    (accounts ?? []).map((a) => [
      a.id as string,
      a.platform === "linkedin" ? `${a.username} (LinkedIn)` : `@${a.username}`,
    ]),
  );
  const removedOnPlatform = (p: Post) => p.post_variants.some((v) => v.removed_on_platform_at);
  const cover = (p: Post) => [...p.media].sort((a, b) => a.position - b.position)[0]?.public_url;
  const handles = (p: Post) => p.post_variants.map((v) => usernames.get(v.social_account_id) ?? "account").join(", ");
  const hasAccounts = (accounts?.length ?? 0) > 0;
  const name = (user.email ?? "").split("@")[0];
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: org.timezone,
  });

  const attention = (where: "side" | "mobile-only") =>
    failed && failed.length > 0 ? (
      <section className={`card attention stack-sm ${where}`}>
        <h2>Needs attention</h2>
        {(failed as unknown as Post[]).map((p) => {
          const err = p.post_variants.find((v) => v.status === "failed")?.error;
          return (
            <div key={p.id} className="stack-sm" style={{ gap: 4 }}>
              <b className="small">
                {STATUS_LABEL[p.status]} · {formatInZone(p.scheduled_at ?? p.created_at, org.timezone)}
              </b>
              <p className="small muted caption">{p.caption || "No caption"}</p>
              {err && (
                <p className="small" style={{ color: "var(--bad)" }}>
                  {err}
                </p>
              )}
            </div>
          );
        })}
        <Link href="/compose" className="button small secondary" style={{ justifySelf: "start" }}>
          <RotateCcw aria-hidden="true" />
          Write it again
        </Link>
      </section>
    ) : null;

  return (
    <div className="page">
      {connected && <p className="notice success">Connected {connected}. You&apos;re ready to post.</p>}

      <div className="page-head">
        <div>
          <p className="eyebrow">{today}</p>
          <h1>
            {greeting(org.timezone)}, {name}
          </h1>
        </div>
        {hasAccounts && (
          <Link href="/compose" className="button desktop-only">
            <Plus aria-hidden="true" />
            New post
          </Link>
        )}
      </div>

      {attention("mobile-only")}

      {!hasAccounts && (
        <section className="card row">
          <div className="stack-sm" style={{ flex: "1 1 260px" }}>
            <b>Setup: 1 step left</b>
            <div className="progress" aria-hidden="true">
              <span className="on" />
              <span className="on" />
              <span />
            </div>
          </div>
          <Link href="/onboarding/connect" className="button">
            <Link2 aria-hidden="true" />
            Connect an account
          </Link>
        </section>
      )}

      <div className="home-grid">
        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h2>Coming up</h2>
              {hasAccounts && (
                <Link href="/compose" className="button secondary small">
                  <CalendarPlus aria-hidden="true" />
                  Schedule a post
                </Link>
              )}
            </div>
            {!upcoming || upcoming.length === 0 ? (
              <p className="empty">
                Nothing scheduled yet. Plan your next post and {APP_NAME} will publish it for you.
              </p>
            ) : (
              <ul className="list">
                {(upcoming as unknown as Post[]).map((p) => {
                  const { day, time } = dayAndTime(p.scheduled_at!, org.timezone);
                  return (
                    <li key={p.id}>
                      <span className="when-col">
                        <b>{day}</b>
                        <span className="muted">{time}</span>
                      </span>
                      {cover(p) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="thumb" src={cover(p)} alt="" />
                      ) : (
                        <span className="thumb" />
                      )}
                      <div className="item-body">
                        <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                        <div className="meta">
                          <span className="pill scheduled">Scheduled</span>
                          <span>{handles(p)}</span>
                          <Link href={`/compose?edit=${p.id}`} className="button secondary small">
                            Edit
                            <Pencil aria-hidden="true" />
                          </Link>
                          <form action={cancelScheduledPost}>
                            <input type="hidden" name="post_id" value={p.id} />
                            <button type="submit" className="secondary small" aria-label="Cancel this scheduled post">
                              <X aria-hidden="true" />
                              Cancel
                            </button>
                          </form>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Recent posts</h2>
            </div>
            {!recent || recent.length === 0 ? (
              <p className="empty">
                Nothing posted yet.{" "}
                {hasAccounts ? (
                  <Link href="/compose">Write your first post</Link>
                ) : (
                  "Connect an account to get started."
                )}
              </p>
            ) : (
              <ul className="list">
                {(recent as unknown as Post[]).map((p) => {
                  const { day, time } = dayAndTime(p.published_at ?? p.created_at, org.timezone);
                  const link = p.post_variants.find((v) => v.permalink)?.permalink;
                  return (
                    <li key={p.id}>
                      <span className="when-col">
                        <b>{day}</b>
                        <span className="muted">{time}</span>
                      </span>
                      {cover(p) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="thumb" src={cover(p)} alt="" />
                      ) : (
                        <span className="thumb" />
                      )}
                      <div className="item-body">
                        <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                        <div className="meta">
                          {removedOnPlatform(p) ? (
                            <span className="pill failed">Deleted on Instagram</span>
                          ) : (
                            <span className={`pill ${p.status}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
                          )}
                          <span>{handles(p)}</span>
                          {link && !removedOnPlatform(p) && (
                            <a href={link} target="_blank" rel="noreferrer" className="button secondary small">
                              View post
                              <ExternalLink aria-hidden="true" />
                            </a>
                          )}
                          {removedOnPlatform(p) && <PostAgainButton id={p.id} />}
                        </div>
                      </div>
                      <PostMenu id={p.id} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {deleted && deleted.length > 0 && (
            <details className="card fold">
              <summary>
                <h2>Recently deleted</h2>
                <span className="pill">{deleted.length}</span>
              </summary>
              <p className="small muted">Posts here are removed from {APP_NAME} for good after 7 days.</p>
              <ul className="list">
                {(deleted as unknown as Post[]).map((p) => (
                  <li key={p.id}>
                    {cover(p) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="thumb" src={cover(p)} alt="" />
                    ) : (
                      <span className="thumb" />
                    )}
                    <div className="item-body">
                      <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                      <div className="meta">
                        <span className="pill failed">
                          {p.deleted_reason === "platform" ? "Deleted on Instagram" : `Deleted in ${APP_NAME}`}
                        </span>
                        <span>{daysLeft(p.deleted_at!)}</span>
                      </div>
                      <div className="row-start">
                        <form action={restorePost}>
                          <input type="hidden" name="post_id" value={p.id} />
                          <button type="submit" className="secondary small">
                            Restore
                            <Undo2 aria-hidden="true" />
                          </button>
                        </form>
                        {p.media.length > 0 && <PostAgainButton id={p.id} />}
                        <form action={deletePostNow}>
                          <input type="hidden" name="post_id" value={p.id} />
                          <button type="submit" className="ghost small">
                            Delete now
                          </button>
                        </form>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {archived && archived.length > 0 && (
            <details className="card fold">
              <summary>
                <h2>Archived</h2>
                <span className="pill">{archived.length}</span>
              </summary>
              <ul className="list">
                {(archived as unknown as Post[]).map((p) => (
                  <li key={p.id}>
                    {cover(p) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="thumb" src={cover(p)} alt="" />
                    ) : (
                      <span className="thumb" />
                    )}
                    <div className="item-body">
                      <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                      <div className="row-start">
                        <form action={unarchivePost}>
                          <input type="hidden" name="post_id" value={p.id} />
                          <button type="submit" className="secondary small">
                            Move back to Recent
                            <ArchiveRestore aria-hidden="true" />
                          </button>
                        </form>
                        <form action={deletePost}>
                          <input type="hidden" name="post_id" value={p.id} />
                          <button type="submit" className="ghost small">
                            Delete
                          </button>
                        </form>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <div className="stack">
          {attention("side")}
          <section className="card">
            <div className="card-head">
              <h2>Accounts</h2>
              <Link href="/settings" className="button ghost small">
                Manage
              </Link>
            </div>
            {hasAccounts ? (
              accounts!.map((a) => (
                <div key={a.id} className="account-row">
                  <span className="avatar" aria-hidden="true">
                    {(a.username ?? "?").charAt(0)}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b>{a.platform === "linkedin" ? a.username : `@${a.username}`}</b>
                    <span className="small muted" style={{ display: "block" }}>
                      {a.platform === "linkedin" ? "LinkedIn profile" : "Instagram"}
                    </span>
                  </span>
                  <span className={`pill ${a.status === "connected" ? "published" : "failed"}`}>
                    {a.status === "connected" ? "Connected" : "Reconnect"}
                  </span>
                </div>
              ))
            ) : (
              <p className="muted small">No accounts connected yet.</p>
            )}
          </section>

          <section className="card stack-sm">
            <h2>{nextEvent ? "Next event" : "Event campaigns"}</h2>
            {nextEvent ? (
              <>
                <Link
                  href={`/events/${nextEvent.id}`}
                  className="event-card"
                  style={{ gridTemplateColumns: "64px 1fr" }}
                >
                  <EventThumb startsAt={nextEvent.starts_at} timeZone={org.timezone} flyerUrl={nextEvent.flyer_url} />
                  <span className="item-body">
                    <b>{nextEvent.name}</b>
                    <span className="small muted">{formatInZone(nextEvent.starts_at, org.timezone)}</span>
                    {nextDrafts > 0 && (
                      <span className="small" style={{ color: "var(--warn)" }}>
                        {nextDrafts} draft{nextDrafts === 1 ? "" : "s"} waiting to be scheduled
                      </span>
                    )}
                  </span>
                </Link>
                <Link href="/events" className="button ghost small" style={{ justifySelf: "start" }}>
                  All events
                </Link>
              </>
            ) : (
              <>
                <p className="small muted">
                  Turn one event into a full run of posts: announcement, countdown, day-of and recap.
                </p>
                <Link href="/events/new" className="button secondary small" style={{ justifySelf: "start" }}>
                  Plan an event <CalendarPlus aria-hidden="true" />
                </Link>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function daysLeft(deletedAt: string) {
  const left = Math.ceil((new Date(deletedAt).getTime() + 7 * 864e5 - Date.now()) / 864e5);
  return left <= 1 ? "Removed for good within a day" : `Removed for good in ${left} days`;
}

function PostAgainButton({ id }: { id: string }) {
  return (
    <form action={postAgain}>
      <input type="hidden" name="post_id" value={id} />
      <button type="submit" className="secondary small" title="Publishes the same photos and caption as a new post">
        Post again
        <RotateCcw aria-hidden="true" />
      </button>
    </form>
  );
}

/** "⋯" menu on each recent post: Archive or Delete (Stack only; Instagram isn't touched). */
function PostMenu({ id }: { id: string }) {
  return (
    <details className="menu">
      <summary aria-label="More actions">
        <MoreHorizontal aria-hidden="true" />
      </summary>
      <div className="menu-panel" role="menu">
        <form action={archivePost}>
          <input type="hidden" name="post_id" value={id} />
          <button type="submit" role="menuitem" className="menu-item">
            <Archive aria-hidden="true" />
            Archive
            <span className="hint">Hide it, keep it</span>
          </button>
        </form>
        <form action={deletePost}>
          <input type="hidden" name="post_id" value={id} />
          <button type="submit" role="menuitem" className="menu-item danger-text">
            <Trash2 aria-hidden="true" />
            Delete from {APP_NAME}
            <span className="hint">Kept 7 days. Instagram isn&apos;t changed.</span>
          </button>
        </form>
      </div>
    </details>
  );
}
