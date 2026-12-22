"use client";

import { Building2, ChevronRight, Gauge, LogOut, Settings, Shield, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ThemePicker } from "@/components/theme-picker";
import { UserAvatar } from "@/components/user-avatar";

type Theme = "auto" | "light" | "dark";

/**
 * Tapping your picture opens this panel from the right: who you are, then shortcuts
 * (Profile, Workspaces, Settings, Appearance, Sign out). Swipe right or tap outside to close.
 */
export function AccountMenu({
  className,
  children,
  name,
  email,
  photo,
  role,
  orgName,
  isAdmin,
  showPlan,
  theme,
}: {
  className: string;
  children: ReactNode;
  name: string;
  email: string;
  photo: string | null;
  role: string;
  orgName: string;
  isAdmin: boolean;
  showPlan: boolean;
  theme: Theme;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const startX = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  const close = () => {
    if (!open || closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      setDrag(0);
      trigger.current?.focus();
    }, 220);
  };

  // Close after following a link.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      setOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const item = (href: string, Icon: typeof UserRound, label: string, sub: string) => (
    <Link href={href} className="am-item" onClick={() => pathname === href && close()}>
      <span className="am-icon" aria-hidden="true">
        <Icon />
      </span>
      <span className="am-text">
        <b>{label}</b>
        <span className="small muted">{sub}</span>
      </span>
      <ChevronRight className="am-go" aria-hidden="true" />
    </Link>
  );

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className}
        aria-label="Your account menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div className={`am-layer${closing ? " closing" : ""}`}>
            <div className="am-backdrop" onClick={close} aria-hidden="true" />
            <div
              ref={panel}
              className="am-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Your account"
              style={drag ? { transform: `translateX(${drag}px)`, transition: "none" } : undefined}
              onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
              onTouchMove={(e) => {
                if (startX.current == null) return;
                setDrag(Math.max(0, e.touches[0].clientX - startX.current));
              }}
              onTouchEnd={() => {
                startX.current = null;
                if (drag > 90) close();
                else setDrag(0);
              }}
            >
              <div className="am-head">
                <button type="button" className="am-close" onClick={close} aria-label="Close">
                  <X aria-hidden="true" />
                </button>
                <UserAvatar name={name || email} photo={photo} size={64} className="profile-photo" />
                <span className="am-who">
                  {name ? <b>{name}</b> : <b className="am-email-title">{email}</b>}
                  {name ? (
                    <span className="small muted am-email">{email}</span>
                  ) : (
                    <Link href="/account/edit" className="small">
                      Add your name
                    </Link>
                  )}
                  <span className="am-role">
                    {role} · {orgName}
                  </span>
                </span>
              </div>

              <nav className="am-list" aria-label="Account">
                {item("/account/edit", UserRound, "Profile", "Name, photo and password")}
                {item(
                  "/account",
                  Building2,
                  "Workspaces",
                  isAdmin ? "Switch, edit, create or delete" : "Switch, create or leave",
                )}
                {showPlan && item("/account/plan", Gauge, "Plan and usage", "What you have and what's left")}
                {item("/settings", Settings, "Settings", "Accounts, team and hashtags")}
              </nav>

              <div className="am-section">
                <span className="am-label">Appearance</span>
                <ThemePicker initial={theme} />
              </div>

              <div className="am-foot">
                <Link href="/privacy" className="am-small-link">
                  <Shield aria-hidden="true" /> Privacy &amp; terms
                </Link>
                <form action="/auth/signout" method="post">
                  <button type="submit" className="am-signout">
                    <LogOut aria-hidden="true" /> Sign out
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
