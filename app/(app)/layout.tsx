import { requireWorkspace } from "@/lib/workspace";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/home" className="brand">
            Stack
          </a>
          <nav className="topnav">
            <a href="/home">Home</a>
            <a href="/compose" className="button small">
              + New post
            </a>
          </nav>
            <Who />
        </div>
      </header>
      <main className="wide">{children}</main>
    </>
  );
}

async function Who() {
  const { user, org } = await requireWorkspace();
  return (
    <div className="who">
      <span className="muted">
        {org.name} · {user.email}
      </span>
      <form action="/auth/signout" method="post">
        <button className="secondary small" type="submit">
          Sign out
        </button>
      </form>
    </div>
  );
}
