import { orgKindLabel } from "@/lib/org-kinds";
import { ArrowRightLeft, LogOut, Pencil, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { chosenName, jobTitle, userPhoto } from "@/lib/names";
import { UserAvatar } from "@/components/user-avatar";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { leaveWorkspace, switchWorkspace } from "../settings/team-actions";
import { listWorkspaces, requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Account & workspaces" };

export default async function Account({ searchParams }: PageProps<"/account">) {
  const savedParam = (await searchParams).saved;
  const saved = typeof savedParam === "string" ? savedParam : null;
  const { user, org } = await requireWorkspace();
  const workspaces = await listWorkspaces(user.id);
  const others = workspaces.filter((w) => w.id !== org.id);
  const name = chosenName(user);
  const viaGoogle = (user.app_metadata?.providers as string[] | undefined)?.includes("google");

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <header className="page-head">
        <h1>Account &amp; workspaces</h1>
      </header>

      {saved && (
        <p className="notice success" role="status">
          {saved === "workspace"
            ? "Workspace updated."
            : saved === "password"
              ? "Your password is saved."
              : "Your details are saved."}
        </p>
      )}

      <section className="card stack">
        <h2>Your account</h2>
        <div className="profile-row">
          <UserAvatar name={name || user.email || "?"} photo={userPhoto(user)} size={64} className="profile-photo" />
          <span className="profile-text">
            <b>{name ?? "Add your name"}</b>
            {jobTitle(user) && <span className="small muted">{jobTitle(user)}</span>}
            <span className="small muted profile-email">{user.email}</span>
            <span className="small muted">{viaGoogle ? "Signs in with Google" : "Signs in with an email link"}</span>
          </span>
        </div>
        <div className="card-actions">
          <Link href="/account/edit" className="button secondary">
            Edit account details <Pencil aria-hidden="true" />
          </Link>
          <form action="/auth/signout" method="post">
            <button className="ghost" type="submit">
              Sign out <LogOut aria-hidden="true" />
            </button>
          </form>
        </div>
      </section>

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
          <form action={leaveWorkspace}>
            <input type="hidden" name="org_id" value={org.id} />
            <button className="ghost" type="submit">
              Leave this workspace
            </button>
          </form>
        </div>
      </section>

      <section className="card stack-sm">
        <h2>Switch workspace</h2>
        {others.length > 0 ? (
          <ul className="ws-list">
            {others.map((w) => (
              <li key={w.id}>
                <WorkspaceIcon logo={w.logo_url} name={w.name} />
                <span className="item-body" style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ overflowWrap: "anywhere" }}>{w.name}</b>
                  <span className="small muted">{w.role === "admin" ? "Admin" : "Editor"}</span>
                </span>
                <form action={switchWorkspace}>
                  <input type="hidden" name="org_id" value={w.id} />
                  <button type="submit" className="secondary small">
                    Switch <ArrowRightLeft aria-hidden="true" />
                  </button>
                </form>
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
