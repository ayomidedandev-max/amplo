import { UserAvatar } from "@/components/user-avatar";
import { EmptyState } from "@/components/shapes";
import { accountHandle, accountKind, connectHref } from "@/lib/platforms";
import Link from "next/link";
import { chosenName, userPhoto } from "@/lib/names";
import { AccountAvatar } from "@/components/account-avatar";
import { Plus, Unplug, UserMinus } from "lucide-react";
import { config } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { deleteHashtagSet, disconnectAccount, removeAccount } from "./actions";
import { MenuSelect } from "@/components/grow-menu";
import { SwipeHint, SwipeRow } from "@/components/swipe-row";
import { CopyLink, InviteForm, WhatsAppShare } from "./invite-form";
import { changeRole, removeMember, revokeInvite } from "./team-actions";
import { Handover } from "./handover";

export const metadata = { title: "Settings" };

const ROLES = [
  { value: "editor", label: "Editor" },
  { value: "admin", label: "Admin" },
];

export default async function Settings({ searchParams }: PageProps<"/settings">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const { user, org } = await requireWorkspace();
  const isAdmin = org.role === "admin";
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: accounts }, { data: memberships }, { data: invites }, { data: hashtagSets }] = await Promise.all([
    supabase
      .from("social_account_summaries")
      .select("id, platform, username, status, avatar_url")
      .eq("organization_id", org.id)
      .neq("status", "removed")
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
        photo: userPhoto(data.user),
      };
    }),
  );
  const pending = (invites ?? []).filter((i) => new Date(i.expires_at) > new Date());

  // Who connected each account, so it's clear whose login each one relies on.
  const { data: owners } = await admin.from("social_accounts").select("id, connected_by").eq("organization_id", org.id);
  const connectedBy = new Map((owners ?? []).map((o) => [o.id as string, (o.connected_by as string | null) ?? null]));
  const memberIds = new Set(members.map((m) => m.id));
  const formerIds = [...new Set([...connectedBy.values()].filter((id): id is string => !!id && !memberIds.has(id)))];
  const formerNames = new Map(
    await Promise.all(
      formerIds.map(async (id) => {
        const { data } = await admin.auth.admin.getUserById(id);
        return [id, chosenName(data.user) ?? data.user?.email ?? "A former teammate"] as const;
      }),
    ),
  );
  const ownerName = (accountId: string) => {
    const id = connectedBy.get(accountId);
    if (!id) return null;
    if (id === user.id) return "you";
    const m = members.find((x) => x.id === id);
    return m ? (m.name ?? m.email) : (formerNames.get(id) ?? null);
  };
  const orphaned = (accounts ?? []).filter((a) => {
    const id = connectedBy.get(a.id);
    return a.status !== "disconnected" && !!id && !memberIds.has(id);
  });

  return (
    <div className="page">
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      {error && <p className="notice error">{error}</p>}
      {params.msg === "removed" && <p className="notice success">Account removed from this workspace.</p>}
      {params.msg === "remove-failed" && (
        <p className="notice error">That account couldn&apos;t be removed just now. Please try again.</p>
      )}

      <section className="card stack">
        <div className="card-head">
          <h2>Accounts</h2>
          {isAdmin && (
            <a href="/onboarding/connect" className="button secondary small" style={{ whiteSpace: "nowrap" }}>
              <span>
                Connect<span className="btn-label"> an account</span>
              </span>
              <Plus aria-hidden="true" />
            </a>
          )}
        </div>
        {isAdmin && orphaned.length > 0 && (
          <Handover accounts={orphaned} names={orphaned.map((a) => ownerName(a.id))} />
        )}
        {accounts && accounts.length > 0 ? (
          <div>
            {accounts.map((a) => {
              const row = (
                <>
                  <AccountAvatar platform={a.platform} username={a.username} avatarUrl={a.avatar_url} size={44} />
                  <span className="settings-account-body">
                    <b className="settings-account-name">{accountHandle(a.platform, a.username)}</b>
                    <span className="settings-account-meta">
                      <span className="muted small settings-account-kind">{accountKind(a.platform)}</span>
                      <span className={`pill ${a.status === "connected" ? "published" : "failed"}`}>
                        {a.status === "connected"
                          ? "Connected"
                          : a.status === "expiring"
                            ? "Expires soon"
                            : "Disconnected"}
                      </span>
                    </span>
                    {ownerName(a.id) && (
                      <span className="muted small settings-account-owner">Connected by {ownerName(a.id)}</span>
                    )}
                  </span>
                  {isAdmin && a.status !== "connected" && (
                    <a href={connectHref(a.platform)} className="button secondary small">
                      Reconnect
                    </a>
                  )}
                </>
              );
              const look = "account-row settings-account";
              if (!isAdmin)
                return (
                  <div key={a.id} className={look}>
                    {row}
                  </div>
                );
              const gone = a.status === "disconnected";
              return (
                <SwipeRow
                  key={a.id}
                  as="div"
                  bodyClassName={look}
                  action={gone ? removeAccount : disconnectAccount}
                  fields={{ account_id: a.id }}
                  label={`${gone ? "Remove" : "Disconnect"} ${accountHandle(a.platform, a.username)}`}
                  icon={gone ? undefined : <Unplug aria-hidden="true" />}
                  stays={!gone}
                >
                  {row}
                </SwipeRow>
              );
            })}
          </div>
        ) : (
          <EmptyState>No accounts connected yet.</EmptyState>
        )}
        {isAdmin && accounts && accounts.length > 0 && (
          <SwipeHint>Swipe right on an account to disconnect it, or on a teammate to remove them.</SwipeHint>
        )}
        <p className="small muted">
          {isAdmin
            ? "Tip: make sure at least two people can manage each account on the platform itself, so posting never depends on one person's login."
            : "Only admins can connect or disconnect accounts."}
        </p>
      </section>

      <section className="card stack" id="team">
        <div className="card-head">
          <h2>Team</h2>
          <span className="pill">{members.length}</span>
        </div>
        <ul className="list">
          {members.map((m) => {
            const who = m.name ?? m.email;
            const row = (
              <>
                <UserAvatar name={who} photo={m.photo} size={36} />
                <div className="item-body">
                  <b style={{ overflowWrap: "anywhere" }}>
                    {who}
                    {m.id === user.id && <span className="muted"> (you)</span>}
                  </b>
                  {m.name && (
                    <span className="small muted" style={{ overflowWrap: "anywhere" }}>
                      {m.email}
                    </span>
                  )}
                  {!m.name && m.id === user.id && (
                    <Link href="/account/edit" className="small">
                      Add your name
                    </Link>
                  )}
                </div>
                {isAdmin ? (
                  <form action={changeRole} className="team-role">
                    <input type="hidden" name="user_id" value={m.id} />
                    <MenuSelect
                      key={m.role}
                      compact
                      name="role"
                      label={`Role for ${who}`}
                      options={ROLES}
                      defaultValue={m.role}
                      submitOnPick={m.id !== user.id}
                      // Your own role waits for Save, so one tap can't lock you out of admin
                      saveButton={m.id === user.id}
                    />
                  </form>
                ) : (
                  <span className="pill">{m.role === "admin" ? "Admin" : "Editor"}</span>
                )}
              </>
            );
            return isAdmin && m.id !== user.id ? (
              <SwipeRow
                key={m.id}
                bodyClassName="team-row"
                action={removeMember}
                fields={{ user_id: m.id }}
                label={`Remove ${who}`}
                icon={<UserMinus aria-hidden="true" />}
              >
                {row}
              </SwipeRow>
            ) : (
              <li key={m.id} className="team-row">
                {row}
              </li>
            );
          })}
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
                      <SwipeRow
                        key={i.id}
                        bodyClassName="wrap-row"
                        action={revokeInvite}
                        fields={{ invite_id: i.id }}
                        label={`Cancel the invite for ${i.email}`}
                      >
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
                        </div>
                      </SwipeRow>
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
        <h2>Saved hashtag sets</h2>
        {hashtagSets && hashtagSets.length > 0 ? (
          <ul className="list">
            {hashtagSets.map((h) => (
              <SwipeRow key={h.id} action={deleteHashtagSet} fields={{ set_id: h.id }} label={`Delete set ${h.name}`}>
                <div className="item-body">
                  <b>{h.name}</b>
                  <span className="small muted" style={{ overflowWrap: "anywhere" }}>
                    {(h.tags as string[]).join(" ")}
                  </span>
                </div>
              </SwipeRow>
            ))}
          </ul>
        ) : (
          <p className="small muted">
            None yet. In New post, add hashtags and tap “Save these as a set” to reuse them with one tap.
          </p>
        )}
      </section>
    </div>
  );
}
