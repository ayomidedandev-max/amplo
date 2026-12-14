import Link from "next/link";
import { CalendarPlus, ExternalLink, Link2, Plus, RotateCcw, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatInZone } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";
import { cancelScheduledPost } from "./actions";

export const metadata = { title: "Home · Stack" };

type Variant = { social_account_id: string; status: string; permalink: string | null; error: string | null };
type Post = {
  id: string;
  caption: string;
  status: string;
  created_at: string;
  published_at: string | null;
  scheduled_at: string | null;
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
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()));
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
    "id, caption, status, created_at, published_at, scheduled_at, post_variants(social_account_id, status, permalink, error), media(public_url, position)";
  const weekAgo = daysAgoIso(7);

  const [{ data: accounts }, { data: upcoming }, { data: recent }, { data: failed }] = await Promise.all([
    supabase
      .from("social_account_summaries")
      .select("id, platform, username, status")
      .eq("organization_id", org.id)
      .order("created_at"),
    supabase.from("posts").select(select).eq("organization_id", org.id).eq("status", "scheduled").order("scheduled_at").limit(10),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .in("status", ["published", "partially_published", "publishing"])
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("posts")
      .select(select)
      .eq("organization_id", org.id)
      .in("status", ["failed", "partially_published"])
      .gte("updated_at", weekAgo)
      .order("updated_at", { ascending: false })
      .limit(5),
  ]);

  const usernames = new Map((accounts ?? []).map((a) => [a.id as string, a.username as string]));
  const cover = (p: Post) => [...p.media].sort((a, b) => a.position - b.position)[0]?.public_url;
  const handles = (p: Post) => p.post_variants.map((v) => "@" + (usernames.get(v.social_account_id) ?? "account")).join(", ");
  const hasAccounts = (accounts?.length ?? 0) > 0;
  const name = (user.email ?? "").split("@")[0];
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: org.timezone });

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
                    {err && <p className="small" style={{ color: "var(--bad)" }}>{err}</p>}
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
            Connect Instagram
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
              <p className="empty">Nothing scheduled yet. Plan your next post and Stack will publish it for you.</p>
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
                {hasAccounts ? <Link href="/compose">Write your first post</Link> : "Connect Instagram to get started."}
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
                          <span className={`pill ${p.status}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
                          <span>{handles(p)}</span>
                          {link && (
                            <a href={link} target="_blank" rel="noreferrer" className="button secondary small">
                              <ExternalLink aria-hidden="true" />
                              View on Instagram
                            </a>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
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
                    <b>@{a.username}</b>
                    <span className="small muted" style={{ display: "block" }}>
                      Instagram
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
            <h2>Event campaigns</h2>
            <p className="small muted">Turn one event into a full run of posts: announcement, countdown, day-of and recap.</p>
            <span className="pill" style={{ justifySelf: "start" }}>
              Coming soon
            </span>
          </section>
        </div>
      </div>
    </div>
  );
}
