import { ArrowRightLeft, Pencil, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { DeleteWorkspaceButton } from "@/components/delete-workspace-button";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { orgKindLabel } from "@/lib/org-kinds";
import { listWorkspaces, requireWorkspace } from "@/lib/workspace";
import { leaveWorkspace, switchWorkspace } from "../settings/team-actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { accountLabel } from "@/lib/platforms";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Workspaces" };

/** Your workspaces: the one you're in, the others to switch to, create or delete. (Profile lives in the account menu.) */
export default async function Workspaces({ searchParams }: PageProps<"/account">) {
  const params = await searchParams;
  const saved = typeof params.saved === "string" ? params.saved : null;
  const deleted = typeof params.deleted === "string" ? params.deleted : null;
  const { user, org } = await requireWorkspace();
  const workspaces = await listWorkspaces(user.id);
  const others = workspaces.filter((w) => w.id !== org.id);
  // Accounts this person connected here: they keep running on their login after they leave.
  const { data: mine } = await createAdminClient()
    .from("social_accounts")
    .select("id, platform, username")
    .eq("organization_id", org.id)
    .eq("connected_by", user.id)
    .not("status", "in", "(disconnected,removed)");

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <header className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <h1>Workspaces</h1>
          <p className="muted">Switch between your organizations, start a new one, or tidy up old ones.</p>
        </div>
      </header>

      {saved === "workspace" && (
        <p className="notice success" role="status">
          Workspace updated.
        </p>
      )}
      {deleted && (
        <p className="notice success" role="status">
          {deleted} was deleted.
        </p>
      )}
      {params.error === "delete" && (
        <p className="notice error" role="alert">
          That workspace couldn&apos;t be deleted. Only its admins can delete it.
        </p>
      )}

      <section className="card stack">
        <h2>Current workspace</h2>
        <div className="profile-row">
          <WorkspaceIcon logo={org.logo_url} name={org.name} size={64} />
          <span className="profile-text">
            <b>{org.name}</b>
            {(orgKindLabel(org.kind, org.kind_other) || org.parent_organization) && (
              <span className="small muted">
                {[orgKindLabel(org.kind, org.kind_other), org.parent_organization].filter(Boolean).join(" · ")}
              </span>
            )}
            <span className="small muted">You&apos;re {org.role === "admin" ? "an admin" : "an editor"}</span>
          </span>
        </div>
        <div className="card-actions">
          {org.role === "admin" ? (
            <Link href="/account/workspace" className="button secondary">
              Edit workspace <Pencil aria-hidden="true" />
            </Link>
          ) : (
            <Link href="/settings" className="button secondary">
              Workspace settings <Settings aria-hidden="true" />
            </Link>
          )}
          {mine && mine.length > 0 ? (
            <ConfirmDialog
              trigger="Leave this workspace"
              triggerClassName="ghost"
              title={`Leave ${org.name}?`}
              proceedLabel="Leave workspace"
              action={leaveWorkspace}
              fields={{ org_id: org.id }}
            >
              <p>You connected {mine.length === 1 ? "this account" : "these accounts"}:</p>
              <ul>
                {mine.map((a) => (
                  <li key={a.id}>{accountLabel(a.platform, a.username)}</li>
                ))}
              </ul>
              <p>
                {mine.length === 1 ? "It keeps" : "They keep"} posting through your login after you leave. Before you
                go, make sure another admin can manage {mine.length === 1 ? "it" : "them"} on the platform, so they can
                reconnect with their own login. Admins will see a reminder in Settings.
              </p>
            </ConfirmDialog>
          ) : (
            <form action={leaveWorkspace}>
              <input type="hidden" name="org_id" value={org.id} />
              <button className="ghost" type="submit">
                Leave this workspace
              </button>
            </form>
          )}
        </div>
      </section>

      <section className="card stack-sm">
        <h2>Other workspaces</h2>
        {others.length > 0 ? (
          <ul className="ws-list">
            {others.map((w) => (
              <li key={w.id}>
                <WorkspaceIcon logo={w.logo_url} name={w.name} />
                <span className="item-body" style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ overflowWrap: "anywhere" }}>{w.name}</b>
                  <span className="small muted">{w.role === "admin" ? "Admin" : "Editor"}</span>
                </span>
                <span className="ws-actions">
                  <form action={switchWorkspace}>
                    <input type="hidden" name="org_id" value={w.id} />
                    <button type="submit" className="secondary small">
                      Switch <ArrowRightLeft aria-hidden="true" />
                    </button>
                  </form>
                  {w.role === "admin" && <DeleteWorkspaceButton orgId={w.id} name={w.name} current={false} />}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">
            You&apos;re only in {org.name} for now. When someone invites you to another workspace, or you create one, it
            shows up here.
          </p>
        )}
        <Link href="/onboarding/details?new=1" className="button small" style={{ justifySelf: "start" }}>
          Create a new workspace <Plus aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
