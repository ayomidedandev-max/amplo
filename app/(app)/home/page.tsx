import { keepDeletedDays } from "@/lib/limits";
import { countdownLabel } from "@/lib/countdown";
import { homeGreeting } from "@/lib/greetings";
import { Shape, EmptyState } from "@/components/shapes";
import { accountLabel, PLATFORM_NAME } from "@/lib/platforms";
import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { SetupCard, type SetupStep } from "./setup-card";
import { occasionFor } from "@/lib/occasion-prompt";
import { OccasionPopup } from "./occasion-popup";
import { InstallBar } from "@/components/install-prompt";
import {
  Archive,
  ArchiveRestore,
  CalendarPlus,
  ExternalLink,
  Link2,
  MessageCircle,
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
import { chosenName, firstName } from "@/lib/names";
import { AccountsRow, PlatformBadge } from "@/components/account-avatar";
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
  format?: string;
  parent_post_id?: string | null;
  post_variants: Variant[];
  media: { public_url: string; position: number; kind?: string }[];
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
  // A holiday coming up? Not while Home is already telling them something else. Looked up alongside the rest.
  const quiet = !!(connected || params.password || params.msg || params.deleted || params.welcome);
  const holiday = quiet ? null : occasionFor(user.id, org).catch(() => null);
  const supabase = await createClient();
  const select =
    "id, caption, status, format, parent_post_id, created_at, published_at, scheduled_at, archived_at, deleted_at, deleted_reason, post_variants(social_account_id, status, permalink, error, removed_on_platform_at), media(public_url, position, kind)";
  const weekAgo = daysAgoIso(7);

  const [
    { data: accounts },
    { data: upcoming },
    { data: recent },
    { data: failed },
    { data: archived },
    { data: deleted },
    { data: nextEvents },
    { data: drafts },
  ] = await Promise.all([
    supabase
      .from("social_account_summaries")
      .select("id, platform, username, status, avatar_url")
      .eq("organization_id", org.id)
      .neq("status", "removed")
      .order("created_at"),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .eq("status", "scheduled")
      .is("deleted_at", null)
      .is("parent_post_id", null)
      .order("scheduled_at")
      .limit(10),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .in("status", ["published", "partially_published", "publishing"])
      .is("archived_at", null)
      .is("deleted_at", null)
      .is("parent_post_id", null)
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
      .is("parent_post_id", null)
      .order("archived_at", { ascending: false })
      .limit(20),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .not("deleted_at", "is", null)
      .is("parent_post_id", null)
      .order("deleted_at", { ascending: false })
      .limit(20),
    supabase
      .from("events")
      .select("id, name, starts_at, venue, flyer_url, posts(status, deleted_at)")
      .eq("organization_id", org.id)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(1),
    supabase
      .from("posts")
      .select(`${select}, updated_at, events(name)`)
      .eq("organization_id", org.id)
      .eq("status", "draft")
      .is("deleted_at", null)
      .is("parent_post_id", null)
      .order("updated_at", { ascending: false })
      .limit(30),
  ]);
  // Stories that go out alongside a main post ("Also share to Story").
  const parentIds = [...(upcoming ?? []), ...(recent ?? [])].map((p) => p.id);
  const { data: companions } = parentIds.length
    ? await supabase
        .from("posts")
        .select("parent_post_id, status")
        .in("parent_post_id", parentIds)
        .is("deleted_at", null)
    : { data: [] as { parent_post_id: string; status: string }[] };
  const storyOf = new Map((companions ?? []).map((c) => [c.parent_post_id as string, c.status as string]));
  const formatPill = (p: Post) =>
    p.format === "story" ? (
      <span className="pill">Story</span>
    ) : storyOf.has(p.id) ? (
      <span className={`pill ${storyOf.get(p.id) === "failed" ? "failed" : ""}`}>
        + Story{storyOf.get(p.id) === "failed" ? " failed" : ""}
      </span>
    ) : null;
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
    (accounts ?? []).map((a) => [a.id as string, accountLabel(a.platform as string, a.username as string)]),
  );
  const removedOnPlatform = (p: Post) => p.post_variants.some((v) => v.removed_on_platform_at);
  const coverMedia = (p: Post) => [...p.media].sort((a, b) => a.position - b.position)[0];
  const handles = (p: Post) => p.post_variants.map((v) => usernames.get(v.social_account_id) ?? "account").join(", ");
  // Recent posts show where they went by platform (Instagram, TikTok…), not by account name.
  const platformOf = new Map((accounts ?? []).map((a) => [a.id as string, a.platform as string]));
  const platforms = (p: Post) =>
    Array.from(
      new Set(p.post_variants.map((v) => platformOf.get(v.social_account_id)).filter((x): x is string => !!x)),
    );
  const hasAccounts = (accounts?.length ?? 0) > 0;
  const name = firstName(user);
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: org.timezone,
  });

  const attention = (where: "side" | "mobile-only") =>
    failed && failed.length > 0 ? (
      <section className={`card attention stack ${where}`}>
        <div className="stack-sm" style={{ gap: 2 }}>
          <h2>Needs attention</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {failed.length === 1 ? "This one didn't make it out." : `${failed.length} posts didn't make it out.`} Give
            it another go, or dismiss it once it&apos;s sorted.
          </p>
        </div>
        {(failed as unknown as Post[]).map((p) => {
          // Older messages were saved under the app's old name.
          const err = p.post_variants.find((v) => v.status === "failed")?.error?.replace(/\bStack(?='s|\b)/g, APP_NAME);
          const allFailed = p.status === "failed";
          return (
            <div key={p.id} className="attention-item">
              <b className="small">
                {STATUS_LABEL[p.status]} · {formatInZone(p.scheduled_at ?? p.created_at, org.timezone)}
              </b>
              <p className="small muted caption">{p.caption || "No caption"}</p>
              {err && <p className="small attention-error">{err}</p>}
              <div className="item-actions">
                {allFailed && (
                  <Link href={`/compose?edit=${p.id}`} className="button secondary small">
                    Fix <Pencil aria-hidden="true" />
                  </Link>
                )}
                {allFailed && (
                  <form action={postAgain}>
                    <input type="hidden" name="post_id" value={p.id} />
                    <button type="submit" className="secondary small">
                      Try again <RotateCcw aria-hidden="true" />
                    </button>
                  </form>
                )}
                <form action={archivePost}>
                  <input type="hidden" name="post_id" value={p.id} />
                  <button type="submit" className="ghost small">
                    Dismiss
                  </button>
                </form>
              </div>
            </div>
          );
        })}
      </section>
    ) : null;

  // "Finish setting up": admins see the workspace steps too; editors just their own.
  const isAdmin = org.role === "admin";
  const keepDays = await keepDeletedDays(org.id);
  const [{ count: memberCount }, { count: inviteCount }] = isAdmin
    ? await Promise.all([
        supabase.from("memberships").select("user_id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase
          .from("invitations")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org.id)
          .is("accepted_at", null),
      ])
    : [{ count: 0 }, { count: 0 }];
  const setupSteps: SetupStep[] = [
    { label: "Create your account", done: true },
    {
      label: "Add your name and photo",
      done: !!chosenName(user),
      href: "/account/edit",
    },
    ...(isAdmin
      ? [
          {
            label: "Add a workspace icon",
            done: !!org.logo_url,
            href: "/account/workspace",
          },
          {
            label: "Connect an account",
            done: hasAccounts,
            href: "/onboarding/connect",
          },
          {
            label: "Invite your team",
            done: (memberCount ?? 0) > 1 || (inviteCount ?? 0) > 0,
            href: "/settings#team",
          },
        ]
      : []),
  ];
  const showSetup = setupSteps.some((s) => !s.done);
  const occasion = hasAccounts ? await holiday : null;

  return (
    <div className="page">
      {occasion && <OccasionPopup key={`${org.id}-${occasion.key}`} occasion={occasion} />}
      {connected && <p className="notice success">{connected} is connected. Time to post something great!</p>}
      {params.password && (
        <p className="notice success" role="status">
          Your new password is set. You&apos;re signed in.
        </p>
      )}
      {params.msg === "draft" && <p className="notice success">Draft saved. Pick it up any time under Drafts.</p>}
      {params.deleted && (
        <p className="notice success" role="status">
          {typeof params.deleted === "string" ? params.deleted : "The workspace"} was deleted. You&apos;re now in{" "}
          {org.name}.
        </p>
      )}
      {params.welcome && (
        <p className="notice success">
          Welcome to {org.name}! This is Home: your accounts, what&apos;s coming up, and anything that needs a hand.
        </p>
      )}

      <div className="greeting-card">
        <Shape name="waves" className="greeting-waves" />
        <Shape name="sparkle" className="greeting-sparkle" />
        <div>
          <p className="eyebrow">{today}</p>
          <h1>{homeGreeting(name, org.timezone)}</h1>
        </div>
        {hasAccounts && (
          <Link href="/compose" className="button desktop-only">
            <Plus aria-hidden="true" />
            New post
          </Link>
        )}
      </div>

      {showSetup && <SetupCard steps={setupSteps} />}
      <InstallBar />

      {hasAccounts && <AccountsRow accounts={accounts!} canAdd={org.role === "admin"} />}

      {attention("mobile-only")}

      {!hasAccounts && (
        <section className="card row">
          <div className="stack-sm" style={{ flex: "1 1 260px" }}>
            <b>One step to go: connect an account</b>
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
              <EmptyState>
                A quiet week so far. Plan your next post and {APP_NAME} will publish it right on time.
              </EmptyState>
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
                      {coverMedia(p) ? <Thumb media={coverMedia(p)} /> : <span className="thumb" />}
                      <div className="item-body">
                        <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                        <div className="meta">
                          <span className="pill scheduled">Scheduled</span>
                          {formatPill(p)}
                          <span>{handles(p)}</span>
                        </div>
                        <div className="item-actions">
                          <Link href={`/compose?edit=${p.id}`} className="button secondary small">
                            Edit
                            <Pencil aria-hidden="true" />
                          </Link>
                          <form action={cancelScheduledPost}>
                            <input type="hidden" name="post_id" value={p.id} />
                            <button type="submit" className="ghost small" aria-label="Cancel this scheduled post">
                              Cancel
                              <X aria-hidden="true" />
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

          <div className="fold-group">
            {drafts && drafts.length > 0 && (
              <details className="card fold" id="drafts" open={params.msg === "draft" || undefined}>
                <summary>
                  <h2>Drafts</h2>
                  <span className="pill">{drafts.length}</span>
                </summary>
                <ul className="list">
                  {(drafts as unknown as (Post & { updated_at: string; events: { name: string } | null })[]).map(
                    (p) => {
                      const { day, time } = dayAndTime(p.updated_at ?? p.created_at, org.timezone);
                      const ev = Array.isArray(p.events) ? p.events[0] : p.events;
                      return (
                        <li key={p.id}>
                          <span className="when-col">
                            <b>{day}</b>
                            <span className="muted">{time}</span>
                          </span>
                          {coverMedia(p) ? <Thumb media={coverMedia(p)} /> : <span className="thumb" />}
                          <div className="item-body">
                            <p className="caption">{p.caption || <i className="muted">No caption yet</i>}</p>
                            <div className="meta">
                              <span className="pill draft">Draft</span>
                              {ev?.name && <span className="small muted">{ev.name}</span>}
                              {p.scheduled_at && (
                                <span className="small muted">
                                  Planned for {dayAndTime(p.scheduled_at, org.timezone).day}
                                </span>
                              )}
                              <span className="platform-list">
                                {platforms(p).map((pl) => (
                                  <span key={pl} className="platform-chip" title={PLATFORM_NAME[pl] ?? pl}>
                                    <PlatformBadge platform={pl} size={18} />
                                    <span className="sr-only">{PLATFORM_NAME[pl] ?? pl}</span>
                                  </span>
                                ))}
                              </span>
                            </div>
                            <div className="item-actions">
                              <Link href={`/compose?edit=${p.id}`} className="button secondary small">
                                Continue
                                <Pencil aria-hidden="true" />
                              </Link>
                              <form action={deletePost}>
                                <input type="hidden" name="post_id" value={p.id} />
                                <button type="submit" className="ghost small" aria-label="Delete this draft">
                                  Delete
                                  <X aria-hidden="true" />
                                </button>
                              </form>
                            </div>
                          </div>
                        </li>
                      );
                    },
                  )}
                </ul>
              </details>
            )}

            {!recent || recent.length === 0 ? (
              <section className="card">
                <div className="card-head">
                  <h2>Recent posts</h2>
                </div>
                <EmptyState tone="coral">
                  Nothing posted yet. Your first post is just a tap away!{" "}
                  {hasAccounts ? (
                    <Link href="/compose">Write your first post</Link>
                  ) : (
                    "Connect an account to get going."
                  )}
                </EmptyState>
              </section>
            ) : (
              // Folded by default so Home stays short; tap "Show" to open it, like Recently deleted
              <details className="card fold">
                <summary>
                  <h2>Recent posts</h2>
                  <span className="pill">{recent.length}</span>
                </summary>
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
                        {coverMedia(p) ? <Thumb media={coverMedia(p)} /> : <span className="thumb" />}
                        <div className="item-body">
                          <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                          <div className="meta">
                            {removedOnPlatform(p) ? (
                              <span className="pill failed">Deleted on Instagram</span>
                            ) : (
                              <span className={`pill ${p.status}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
                            )}
                            {formatPill(p)}
                            <span className="platform-list">
                              {platforms(p).map((pl) => (
                                <span key={pl} className="platform-chip" title={PLATFORM_NAME[pl] ?? pl}>
                                  <PlatformBadge platform={pl} size={18} />
                                  <span className="sr-only">{PLATFORM_NAME[pl] ?? pl}</span>
                                </span>
                              ))}
                            </span>
                            {link && !removedOnPlatform(p) && (
                              <a href={link} target="_blank" rel="noreferrer" className="button secondary small">
                                View post
                                <ExternalLink aria-hidden="true" />
                              </a>
                            )}
                            {!removedOnPlatform(p) && p.post_variants.some((v) => v.status === "published") && (
                              <Link href={`/share/${p.id}`} className="button secondary small">
                                WhatsApp
                                <MessageCircle aria-hidden="true" />
                              </Link>
                            )}
                            {removedOnPlatform(p) && <PostAgainButton id={p.id} />}
                          </div>
                        </div>
                        <PostMenu id={p.id} keepDays={keepDays} />
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}

            {deleted && deleted.length > 0 && (
              <details className="card fold">
                <summary>
                  <h2>Recently deleted</h2>
                  <span className="pill">{deleted.length}</span>
                </summary>
                <p className="small muted">
                  Posts here are removed from {APP_NAME} for good after {keepDays} days.
                </p>
                <ul className="list">
                  {(deleted as unknown as Post[]).map((p) => (
                    <li key={p.id}>
                      {coverMedia(p) ? <Thumb media={coverMedia(p)} /> : <span className="thumb" />}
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
                      {coverMedia(p) ? <Thumb media={coverMedia(p)} /> : <span className="thumb" />}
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
        </div>

        <div className="stack">
          {attention("side")}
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
                    {countdownLabel(nextEvent.starts_at) && (
                      <span className="pill countdown">{countdownLabel(nextEvent.starts_at)}</span>
                    )}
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
                  Add an event and keep all its posts together, from the first teaser to the thank-you.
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

/** "⋯" menu on each recent post: Archive or Delete (the app only; Instagram isn't touched). */
function PostMenu({ id, keepDays }: { id: string; keepDays: number }) {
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
            <span className="hint">Kept {keepDays} days. Instagram isn&apos;t changed.</span>
          </button>
        </form>
      </div>
    </details>
  );
}

/** Post thumbnail: the first photo, or a still from the video. */
function Thumb({ media }: { media?: { public_url: string; kind?: string } }) {
  if (!media) return null;
  return media.kind === "video" ? (
    <video
      className="thumb"
      src={`${media.public_url}#t=0.5`}
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="thumb" src={media.public_url} alt="" />
  );
}
