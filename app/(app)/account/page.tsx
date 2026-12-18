import { PhotoPicker } from "@/components/photo-picker";
import { orgKindLabel } from "@/lib/org-kinds";
import { ArrowRightLeft, Check, LogOut, Pencil, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { chosenName, jobTitle, userPhoto } from "@/lib/names";
import { NameForm } from "./name-form";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { leaveWorkspace, switchWorkspace } from "../settings/team-actions";
import { listWorkspaces, requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Account & workspaces" };

export default async function Account() {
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

      <section className="card stack-sm">
        <h2>Your account</h2>
        <PhotoPicker initialUrl={userPhoto(user)} name={name || user.email || "?"} />
        <div className="ws-current">
          <span className="item-body" style={{ minWidth: 0 }}>
            {name && <b>{name}</b>}
            {jobTitle(user) && <span className="small muted">{jobTitle(user)}</span>}
            <span className={name ? "small muted" : ""} style={{ overflowWrap: "anywhere" }}>
              {user.email}
            </span>
            <span className="small muted">{viaGoogle ? "Signs in with Google" : "Signs in with an email link"}</span>
          </span>
        </div>
        <NameForm current={name ?? ""} />
        <form action="/auth/signout" method="post">
          <button className="secondary small" type="submit">
            Sign out <LogOut aria-hidden="true" />
          </button>
        </form>
      </section>

      <section className="card stack-sm">
        <h2>Current workspace</h2>
        <div className="ws-current">
          <WorkspaceIcon logo={org.logo_url} name={org.name} size={56} />
          <span className="item-body" style={{ minWidth: 0 }}>
            <b>{org.name}</b>
            <span className="small muted">
              {[orgKindLabel(org.kind, org.kind_other), org.parent_organization].filter(Boolean).join(" · ")}
            </span>
            <span className="small muted">You&apos;re {org.role === "admin" ? "an admin" : "an editor"}</span>
          </span>
          <Check aria-hidden="true" style={{ marginLeft: "auto", color: "var(--accent)", flex: "none" }} />
        </div>
        <div className="row-start" style={{ gap: 8 }}>
          {org.role === "admin" && (
            <Link href="/onboarding/details" className="button secondary small">
              Edit name &amp; details <Pencil aria-hidden="true" />
            </Link>
          )}
          <Link href="/settings" className="button secondary small">
            Workspace settings <Settings aria-hidden="true" />
          </Link>
          <form action={leaveWorkspace}>
            <input type="hidden" name="org_id" value={org.id} />
            <button className="ghost small" type="submit">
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
