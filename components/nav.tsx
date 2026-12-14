"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, House, Images, PartyPopper, Plus, Settings, type LucideIcon } from "lucide-react";

const LINKS: { href: string; label: string; icon: LucideIcon; soon?: boolean }[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, soon: true },
  { href: "/events", label: "Events", icon: PartyPopper, soon: true },
  { href: "/library", label: "Library", icon: Images, soon: true },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function SidebarNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="stack-sm" style={{ gap: 4 }}>
      {LINKS.map(({ href, label, icon: Icon, soon }) =>
        soon ? (
          <span key={href} className="nav-link soon" aria-disabled="true">
            <Icon aria-hidden="true" />
            {label}
          </span>
        ) : (
          <Link key={href} href={href} className={`nav-link${path.startsWith(href) ? " active" : ""}`}>
            <Icon aria-hidden="true" />
            {label}
          </Link>
        ),
      )}
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  const tab = (href: string, label: string, Icon: LucideIcon) => (
    <Link href={href} className={`tab${path.startsWith(href) ? " active" : ""}`}>
      <Icon aria-hidden="true" />
      {label}
    </Link>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab("/home", "Home", House)}
      <Link href="/compose" className="tab-plus" aria-label="New post">
        <Plus aria-hidden="true" />
      </Link>
      {tab("/settings", "Settings", Settings)}
    </nav>
  );
}
