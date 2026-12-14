import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Home · Stack" };

type Variant = {
  social_account_id: string;
  status: string;
  permalink: string | null;
  error: string | null;
};
type Post = { id: string; caption: string; status: string; created_at: string; published_at: string | null; post_variants: Variant[] };

const STATUS_LABEL: Record<string, string> = {
  published: "Published",
  partially_published: "Partly published",
  failed: "Failed",
  publishing: "Publishing",
  scheduled: "Scheduled",
  draft: "Draft",
};

export default async function Home({ searchParams }: PageProps<"/home">) {
  const params = await searchParams;
  const connected = typeof params.connected === "string" ? params.connected : null;
  return (
    <>
      {connected && <p className="notice success">Connected {connected}. You&apos;re ready to post.</p>}
        <HomeContent />
    </>
  );
}

async function HomeContent() {
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const [{ data: accounts }, { data: posts }] = await Promise.all([
    supabase
      .from("social_account_summaries")
      .select("id, platform, username, status, token_expires_at")
      .eq("organization_id", org.id)
      .order("created_at"),
    supabase
      .from("posts")
      .select(
        "id, caption, status, created_at, published_at, post_variants(social_account_id, status, permalink, error)",
      )
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const usernames = new Map((accounts ?? []).map((a) => [a.id as string, a.username as string]));
  const firstName = (user.email ?? "").split("@")[0];
  const hasAccounts = (accounts?.length ?? 0) > 0;

  return (
    <div className="home-grid">
      <div className="home-main">
        <div className="row">
          <div>
            <p className="muted" style={{ margin: 0 }}>
              {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: org.timezone })}
            </p>
            <h1 style={{ margin: 0 }}>Hello, {firstName}</h1>
          </div>
          {hasAccounts && (
            <a className="button" href="/compose">
              New post
            </a>
          )}
        </div>

        <section className="card">
          <h2>Recent posts</h2>
          {!posts || posts.length === 0 ? (
            <p className="muted">
              Nothing posted yet.{" "}
              {hasAccounts ? <a href="/compose">Write your first post</a> : "Connect Instagram first."}
            </p>
          ) : (
            <ul className="post-list">
              {(posts as unknown as Post[]).map((p) => (
                <li key={p.id}>
                  <div className="post-meta">
                    <span className={`pill ${p.status}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
                    <span className="muted">
                      {new Date(p.published_at ?? p.created_at).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: org.timezone,
                      })}
                    </span>
                  </div>
                  <p className="caption">{p.caption || <i className="muted">No caption</i>}</p>
                  <div className="variants">
                    {p.post_variants.map((v, i) => (
                      <span key={i} className="muted">
                        @{usernames.get(v.social_account_id) ?? "account"}:{" "}
                        {v.permalink ? (
                          <a href={v.permalink} target="_blank" rel="noreferrer">
                            view post
                          </a>
                        ) : (
                          v.error ?? v.status
                        )}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="home-side">
        <section className="card">
          <h2>Connected accounts</h2>
          {hasAccounts ? (
            <ul className="account-list">
              {accounts!.map((a) => (
                <li key={a.id}>
                  <span>
                    <b>@{a.username}</b> <span className="muted">· {a.platform}</span>
                  </span>
                  <span className={`pill ${a.status === "connected" ? "published" : "failed"}`}>{a.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No accounts yet.</p>
          )}
          <a href="/onboarding/connect">{hasAccounts ? "Connect another account" : "Connect Instagram"}</a>
        </section>
        <section className="card">
          <h2>Workspace</h2>
          <p style={{ margin: 0 }}>
            <b>{org.name}</b>
          </p>
          {org.parent_organization && <p className="muted" style={{ margin: 0 }}>{org.parent_organization}</p>}
          <p className="muted" style={{ margin: "8px 0 0" }}>
            Time zone: {org.timezone} · You&apos;re {org.role === "admin" ? "an admin" : "an editor"}
          </p>
        </section>
      </aside>
    </div>
  );
}
