"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/home", label: "Home" },
  { href: "/calendar", label: "Calendar", soon: true },
  { href: "/events", label: "Events", soon: true },
  { href: "/library", label: "Library", soon: true },
  { href: "/settings", label: "Settings" },
];

export function SidebarNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="stack-sm" style={{ gap: 4 }}>
      {LINKS.map((l) =>
        l.soon ? (
          <span key={l.href} className="nav-link soon" aria-disabled="true">
            <span className="icon" aria-hidden="true" />
            {l.label}
          </span>
        ) : (
          <Link key={l.href} href={l.href} className={`nav-link${path.startsWith(l.href) ? " active" : ""}`}>
            <span className="icon" aria-hidden="true" />
            {l.label}
          </Link>
        ),
      )}
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  const tab = (href: string, label: string) => (
    <Link href={href} className={`tab${path.startsWith(href) ? " active" : ""}`}>
      <span className="icon" aria-hidden="true" />
      {label}
    </Link>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab("/home", "Home")}
      <Link href="/compose" className="tab-plus" aria-label="New post">
        +
      </Link>
      {tab("/settings", "Settings")}
    </nav>
  );
}
