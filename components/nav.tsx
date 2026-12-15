"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, House, Images, PartyPopper, Plus, Settings, type LucideIcon } from "lucide-react";

const LINKS: { href: string; label: string; icon: LucideIcon; soon?: boolean }[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, soon: true },
  { href: "/events", label: "Events", icon: PartyPopper },
  { href: "/library", label: "Library", icon: Images, soon: true },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

const badge = (n: number) =>
  n > 0 ? (
    <span className="nav-badge" aria-label={`${n} unread`}>
      {n > 9 ? "9+" : n}
    </span>
  ) : null;

export function SidebarNav({ unread = 0 }: { unread?: number }) {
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
            {href === "/notifications" && badge(unread)}
          </Link>
        ),
      )}
    </nav>
  );
}

export function TabBar({ unread = 0 }: { unread?: number }) {
  const path = usePathname();
  const tab = (href: string, label: string, Icon: LucideIcon, count = 0) => (
    <Link href={href} className={`tab${path.startsWith(href) ? " active" : ""}`}>
      <Icon aria-hidden="true" />
      {label}
      {badge(count)}
    </Link>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {tab("/home", "Home", House)}
      {tab("/events", "Events", PartyPopper)}
      <Link href="/compose" className="tab-plus" aria-label="New post">
        <Plus aria-hidden="true" />
      </Link>
      {tab("/notifications", "Alerts", Bell, unread)}
      {tab("/settings", "Settings", Settings)}
    </nav>
  );
}
