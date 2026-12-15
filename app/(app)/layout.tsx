import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { Plus } from "lucide-react";
import { SidebarNav, TabBar } from "@/components/nav";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, org } = await requireWorkspace();
  const initial = org.name.trim().charAt(0) || "S";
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
        <Link href="/home" className="brand">
          <WorkspaceIcon logo={org.logo_url} initial={initial} />
          <span>
            <span className="brand-name" style={{ display: "block" }}>
              {APP_NAME}
            </span>
            <span className="brand-sub" style={{ display: "block" }}>
              {org.name}
            </span>
          </span>
        </Link>
        <Link href="/compose" className="button new-post">
          <Plus aria-hidden="true" />
          New post
        </Link>
        <SidebarNav unread={unread ?? 0} />
        <div className="sidebar-foot">
          <div className="me">
            <span className="avatar" aria-hidden="true">
              {(user.email ?? "?").charAt(0)}
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="me-email" style={{ display: "block" }}>
                {user.email}
              </span>
              <span className="small muted">{org.role === "admin" ? "Admin" : "Editor"}</span>
            </span>
          </div>
        </div>
      </aside>

      <div className="content">
        <header className="mobile-top">
          <Link href="/home" className="brand" style={{ padding: 0 }}>
            <WorkspaceIcon logo={org.logo_url} initial={initial} />
            <span className="brand-name">{APP_NAME}</span>
          </Link>
          <span className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {org.name}
          </span>
        </header>
        {children}
      </div>
      <TabBar unread={unread ?? 0} />
    </div>
  );
}

function WorkspaceIcon({ logo, initial }: { logo: string | null; initial: string }) {
  return logo ? (
    <span className="avatar square has-logo" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" />
    </span>
  ) : (
    <span className="avatar square" aria-hidden="true">
      {initial}
    </span>
  );
}
