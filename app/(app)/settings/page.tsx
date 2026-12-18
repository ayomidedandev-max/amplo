import { accountHandle, accountKind, connectHref } from "@/lib/platforms";
import Link from "next/link";
import { LogoPicker } from "@/app/onboarding/icon/logo-picker";
import { chosenName } from "@/lib/names";
import { AccountAvatar } from "@/components/account-avatar";
import { Plus, Unplug, UserMinus } from "lucide-react";
import { config } from "@/lib/config";
import { cookies } from "next/headers";
import { ThemePicker } from "@/components/theme-picker";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { deleteHashtagSet, disconnectAccount } from "./actions";
import { CopyLink, InviteForm, WhatsAppShare } from "./invite-form";
import { changeRole, removeMember, revokeInvite } from "./team-actions";

export const metadata = { title: "Settings" };

const KIND: Record<string, string> = {
  student_association: "Student association or club",
  faith_group: "Faith group",
  non_profit: "Non-profit or NGO",
  small_business: "Small business",
  other: "Other",
};

export default async function Settings({ searchParams }: PageProps<"/settings">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const { user, org } = await requireWorkspace();
  const isAdmin = org.role === "admin";
  const supabase = await createClient();
  const savedTheme = (await cookies()).get("theme")?.value;
  const theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "auto";
  const admin = createAdminClient();

  const [{ data: accounts }, { data: memberships }, { data: invites }, { data: hashtagSets }] = await Promise.all([
    supabase
      .from("social_account_summaries")
      .select("id, platform, username, status, avatar_url")
      .eq("organization_id", org.id)
      .order("created_at"),
    admin.from("memberships").select("user_id, role, created_at").eq("organization_id", org.id).order("created_at"),
    isAdmin
      ? admin
          .from("invitations")
          .select("id, email, role, token, expires_at")
          .eq("organization_id", org.id)
          .is("accepted_at", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({
          data: [] as { id: string; email: string; role: string; token: string; expires_at: string }[],
        }),
    supabase.from("hashtag_sets").select("id, name, tags").eq("organization_id", org.id).order("created_at"),
  ]);

  const members = await Promise.all(
    (memberships ?? []).map(async (m) => {
      const { data } = await admin.auth.admin.getUserById(m.user_id as string);
      return {
        id: m.user_id as string,
        role: m.role as string,
        email: data.user?.email ?? "Unknown",
        name: chosenName(data.user),
      };
    }),
  );
  const pending = (invites ?? []).filter((i) => new Date(i.expires_at) > new Date());

  return (
    <div className="page">
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      {error && <p className="notice error">{error}</p>}

      <section className="card stack">
        <div className="card-head">
          <h2>Connected accounts</h2>
          {isAdmin && (
            <a href="/onboarding/connect" className="button secondary small">
              Connect an account
              <Plus aria-hidden="true" />
            </a>
          )}
        </div>
        {accounts && accounts.length > 0 ? (
          <div>
            {accounts.map((a) => (
              <div key={a.id} className="account-row" style={{ flexWrap: "wrap" }}>
                <AccountAvatar platform={a.platform} username={a.username} avatarUrl={a.avatar_url} size={40} />
                <span className="account-name">
                  <b>{accountHandle(a.platform, a.username)}</b>{" "}
                  <span className="muted small">{accountKind(a.platform)}</span>
                </span>
                <span className={`pill ${a.status === "connected" ? "published" : "failed"}`}>
                  {a.status === "connected" ? "Connected" : a.status === "expiring" ? "Expires soon" : "Disconnected"}
                </span>
                {isAdmin && a.status !== "connected" && (
                  <a href={connectHref(a.platform)} className="button secondary small">
                    Reconnect
                  </a>
                )}
                {isAdmin && a.status !== "disconnected" && (
                  <form action={disconnectAccount}>
                    <input type="hidden" name="account_id" value={a.id} />
                    <button type="submit" className="danger small">
                      Disconnect
                      <Unplug aria-hidden="true" />
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">No accounts connected yet.</p>
        )}
        <p className="small muted">
          {isAdmin
            ? "LinkedIn connects your personal profile. LinkedIn company Pages and Facebook Pages are coming later."
            : "Only admins can connect or disconnect accounts."}
        </p>
      </section>

      <section className="card stack">
        <div className="card-head">
          <h2>Team</h2>
          <span className="pill">{members.length}</span>
        </div>
        <ul className="list">
          {members.map((m) => (
            <li key={m.id} style={{ alignItems: "center", flexWrap: "wrap" }}>
              <span className="avatar" aria-hidden="true">
                {(m.name ?? m.email).charAt(0).toUpperCase()}
              </span>
              <div className="item-body">
                <b style={{ overflowWrap: "anywhere" }}>
                  {m.name ?? m.email}
                  {m.id === user.id && <span className="muted"> (you)</span>}
                </b>
                {m.name && (
                  <span className="small muted" style={{ overflowWrap: "anywhere" }}>
                    {m.email}
                  </span>
                )}
                {!m.name && m.id === user.id && (
                  <Link href="/account" className="small">
                    Add your name
                  </Link>
                )}
              </div>
              {isAdmin ? (
                <div className="row-start">
                  <form action={changeRole} className="row-start" style={{ gap: 6 }}>
                    <input type="hidden" name="user_id" value={m.id} />
                    <select
                      name="role"
                      defaultValue={m.role}
                      aria-label={`Role for ${m.name ?? m.email}`}
                      style={{ width: "auto", minHeight: 36, padding: "4px 8px" }}
                    >
                      <option value="editor">Editor</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button type="submit" className="ghost small">
                      Save
                    </button>
                  </form>
                  {m.id !== user.id && (
                    <form action={removeMember}>
                      <input type="hidden" name="user_id" value={m.id} />
                      <button type="submit" className="danger small" aria-label={`Remove ${m.name ?? m.email}`}>
                        Remove
                        <UserMinus aria-hidden="true" />
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <span className="pill">{m.role === "admin" ? "Admin" : "Editor"}</span>
              )}
            </li>
          ))}
        </ul>

        {isAdmin && (
          <>
            {pending.length > 0 && (
              <div className="stack-sm">
                <b className="small">Waiting to join</b>
                <ul className="list">
                  {pending.map((i) => {
                    const link = `${config.appUrl}/invite/${i.token}`;
                    return (
                      <li key={i.id} style={{ alignItems: "center", flexWrap: "wrap" }}>
                        <div className="item-body">
                          <b style={{ overflowWrap: "anywhere" }}>{i.email}</b>
                          <span className="small muted">
                            {i.role === "admin" ? "Admin" : "Editor"} · link expires{" "}
                            {new Date(i.expires_at).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              timeZone: org.timezone,
                            })}
                          </span>
                        </div>
                        <div className="row-start">
                          <CopyLink link={link} compact />
                          <WhatsAppShare link={link} workspace={org.name} />
                          <form action={revokeInvite}>
                            <input type="hidden" name="invite_id" value={i.id} />
                            <button type="submit" className="ghost small">
                              Cancel invite
                            </button>
                          </form>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="stack-sm">
              <b className="small">Invite a collaborator</b>
              <InviteForm workspace={org.name} />
            </div>
          </>
        )}
      </section>

      <section className="card stack-sm">
        <h2>Notifications</h2>
        <p className="small muted">Turn on pop-up notifications for this phone or computer, and see recent alerts.</p>
        <Link href="/notifications" className="button secondary small" style={{ justifySelf: "start" }}>
          Notification settings
        </Link>
      </section>

      <section className="card stack-sm">
        <h2>Appearance</h2>
        <p className="small muted">Automatic matches your phone or computer. Your choice is saved on this device.</p>
        <ThemePicker initial={theme} />
      </section>

      <section className="card stack-sm">
        <h2>Saved hashtag sets</h2>
        {hashtagSets && hashtagSets.length > 0 ? (
          <ul className="list">
            {hashtagSets.map((h) => (
              <li key={h.id} style={{ alignItems: "center" }}>
                <div className="item-body">
                  <b>{h.name}</b>
                  <span className="small muted" style={{ overflowWrap: "anywhere" }}>
                    {(h.tags as string[]).join(" ")}
                  </span>
                </div>
                <form action={deleteHashtagSet}>
                  <input type="hidden" name="set_id" value={h.id} />
                  <button type="submit" className="ghost small" aria-label={`Delete set ${h.name}`}>
                    Delete
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">
            None yet. In New post, add hashtags and tap “Save these as a set” to reuse them with one tap.
          </p>
        )}
      </section>

      <section className="card stack-sm">
        <h2>Workspace</h2>
        {isAdmin && <LogoPicker initialUrl={org.logo_url} initial={org.name.trim().charAt(0).toUpperCase() || "A"} />}
        <p>
          <b>{org.name}</b>
        </p>
        {org.parent_organization && <p className="muted">{org.parent_organization}</p>}
        <p className="muted small">
          {KIND[org.kind] ?? org.kind} · Time zone {org.timezone}
        </p>
        {org.description && <p className="muted small">{org.description}</p>}
        {isAdmin && (
          <Link href="/onboarding/details" className="button secondary small" style={{ justifySelf: "start" }}>
            Edit name &amp; details
          </Link>
        )}
      </section>

      <section className="card stack-sm">
        <h2>Your account</h2>
        <p className="muted small">
          Signed in as {user.email}. Switch workspaces, create a new one or sign out from Account &amp; workspaces.
        </p>
        <Link href="/account" className="button secondary small" style={{ justifySelf: "start" }}>
          Account &amp; workspaces
        </Link>
      </section>
    </div>
  );
}
