import { LogOut, Plus, Unplug } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { disconnectAccount } from "./actions";

export const metadata = { title: "Settings · Stack" };

const KIND: Record<string, string> = {
  student_association: "Student association or club",
  faith_group: "Faith group",
  non_profit: "Non-profit or NGO",
  small_business: "Small business",
  other: "Other",
};

export default async function Settings() {
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, platform, username, status")
    .eq("organization_id", org.id)
    .order("created_at");

  return (
    <div className="page">
      <div className="page-head">
        <h1>Settings</h1>
      </div>

      <section className="card stack">
        <div className="card-head">
          <h2>Connected accounts</h2>
          <a href="/onboarding/connect" className="button secondary small">
            <Plus aria-hidden="true" />
            Connect Instagram
          </a>
        </div>
        {accounts && accounts.length > 0 ? (
          <div>
            {accounts.map((a) => (
              <div key={a.id} className="account-row">
                <span className="avatar" aria-hidden="true">
                  {(a.username ?? "?").charAt(0)}
                </span>
                <span style={{ flex: 1 }}>
                  <b>@{a.username}</b> <span className="muted small">Instagram</span>
                </span>
                <span className={`pill ${a.status === "connected" ? "published" : "failed"}`}>
                  {a.status === "connected" ? "Connected" : "Disconnected"}
                </span>
                {org.role === "admin" && a.status === "connected" && (
                  <form action={disconnectAccount}>
                    <input type="hidden" name="account_id" value={a.id} />
                    <button type="submit" className="danger small">
                      <Unplug aria-hidden="true" />
                      Disconnect
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">No accounts connected yet.</p>
        )}
        <p className="small muted">Facebook Pages and LinkedIn are coming soon.</p>
      </section>

      <section className="card stack-sm">
        <h2>Workspace</h2>
        <p>
          <b>{org.name}</b>
        </p>
        {org.parent_organization && <p className="muted">{org.parent_organization}</p>}
        <p className="muted small">
          {KIND[org.kind] ?? org.kind} · Time zone {org.timezone}
        </p>
        {org.description && <p className="muted small">{org.description}</p>}
      </section>

      <section className="card stack-sm">
        <h2>Your account</h2>
        <p className="muted">
          {user.email} · {org.role === "admin" ? "Admin" : "Editor"}
        </p>
        <form action="/auth/signout" method="post">
          <button className="secondary small" type="submit">
            <LogOut aria-hidden="true" />
            Sign out
          </button>
        </form>
      </section>
    </div>
  );
}
