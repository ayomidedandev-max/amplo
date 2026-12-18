import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { FoldAnimator } from "@/components/fold-animator";
import { UserAvatar } from "@/components/user-avatar";
import { Logo } from "@/components/logo";
import Link from "next/link";
import { CalendarDays, ChevronDown, ChevronsUpDown, Plus } from "lucide-react";
import { displayName, userPhoto } from "@/lib/names";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { SidebarNav, TabBar } from "@/components/nav";
import { createClient } from "@/lib/supabase/server";
import { listWorkspaces, requireWorkspace } from "@/lib/workspace";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, org } = await requireWorkspace();
  const workspaces = (await listWorkspaces(user.id)).map((w) => ({
    id: w.id,
    name: w.name,
    logo_url: w.logo_url,
    role: w.role,
  }));
  const supabase = await createClient();
  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("organization_id", org.id)
    .is("read_at", null);
  return (
    <div className="app">
      <aside className="sidebar">
        <WorkspaceSwitcher
          currentId={org.id}
          workspaces={workspaces}
          className="brand switcher"
          label={`${org.name}: switch workspace`}
        >
          <WorkspaceIcon logo={org.logo_url} name={org.name} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="brand-name" style={{ display: "block" }}>
              <Logo height={22} />
            </span>
            <span className="brand-sub" style={{ display: "block" }}>
              {org.name}
            </span>
          </span>
          <ChevronsUpDown aria-hidden="true" className="switcher-icon" />
        </WorkspaceSwitcher>
        <Link href="/compose" className="button new-post">
          <Plus aria-hidden="true" />
          New post
        </Link>
        <SidebarNav unread={unread ?? 0} />
        <div className="sidebar-foot">
          <Link href="/account" className="me" style={{ color: "inherit", textDecoration: "none" }}>
            <UserAvatar name={displayName(user)} photo={userPhoto(user)} />
            <span style={{ minWidth: 0 }}>
              <span className="me-email" style={{ display: "block" }}>
                {displayName(user)}
              </span>
              <span className="small muted">{org.role === "admin" ? "Admin" : "Editor"}</span>
            </span>
          </Link>
        </div>
      </aside>

      <div className="content">
        <header className="mobile-top">
          <WorkspaceSwitcher
            currentId={org.id}
            workspaces={workspaces}
            className="brand switcher top-switcher"
            label={`${org.name}: switch workspace`}
          >
            <WorkspaceIcon logo={org.logo_url} name={org.name} />
            <span style={{ minWidth: 0 }}>
              <span className="brand-name" style={{ display: "block" }}>
                <Logo height={22} />
              </span>
              <span
                className="brand-sub"
                style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {org.name}
              </span>
            </span>
            <ChevronDown aria-hidden="true" className="switcher-icon" />
          </WorkspaceSwitcher>
          <Link href="/calendar" className="top-icon" aria-label="Calendar">
            <CalendarDays aria-hidden="true" />
          </Link>
          <Link href="/account" className="me-mini" aria-label="Your account">
            <UserAvatar name={displayName(user)} photo={userPhoto(user)} />
          </Link>
        </header>
        {children}
      </div>
      <TabBar unread={unread ?? 0} />
      <FoldAnimator />
    </div>
  );
}
