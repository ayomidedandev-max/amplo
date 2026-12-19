"use client";

import { Check, Plus, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { switchWorkspace } from "@/app/(app)/settings/team-actions";
import { WorkspaceIcon } from "@/components/workspace-icon";

type Ws = { id: string; name: string; logo_url: string | null; role: "admin" | "editor" };

/**
 * Tapping the Amplo logo opens this: your workspaces, to switch between, plus "Create a new workspace".
 * A bottom sheet on phones (slides up, swipe down to close) and a dropdown on desktop.
 */
export function WorkspaceSwitcher({
  currentId,
  workspaces,
  className,
  label,
  children,
}: {
  currentId: string;
  workspaces: Ws[];
  className: string;
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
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
    }, 200);
  };

  // close when the page changes (e.g. after "Create a new workspace")
  // A switch always lands on Home, so if you were already there the address doesn't change:
  // close and unlock as soon as the current workspace changes instead.
  const lastWorkspace = useRef(currentId);
  useEffect(() => {
    if (lastWorkspace.current !== currentId) {
      lastWorkspace.current = currentId;
      setOpen(false);
      setClosing(false);
      setSwitching(null);
      setDrag(0);
    }
  }, [currentId]);

  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      setOpen(false);
      setSwitching(null);
    }
  }, [pathname]);

  // If a switch never completes (e.g. a dropped connection), unlock after a while so you can try again.
  useEffect(() => {
    if (!switching) return;
    const t = window.setTimeout(() => setSwitching(null), 10000);
    return () => window.clearTimeout(t);
  }, [switching]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    if (window.matchMedia("(max-width: 820px)").matches) document.body.style.overflow = "hidden";
    sheet.current?.querySelector<HTMLElement>("button, a")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div className={`ws-layer${closing ? " closing" : ""}`}>
            <div className="ws-backdrop" onClick={close} aria-hidden="true" />
            <div
              ref={sheet}
              className="ws-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Switch workspace"
              style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}
            >
              <div
                className="ws-grabber"
                onTouchStart={(e) => (startY.current = e.touches[0].clientY)}
                onTouchMove={(e) => {
                  if (startY.current == null) return;
                  setDrag(Math.max(0, e.touches[0].clientY - startY.current));
                }}
                onTouchEnd={() => {
                  startY.current = null;
                  if (drag > 80) close();
                  else setDrag(0);
                }}
                aria-hidden="true"
              >
                <span />
              </div>
              <p className="ws-sheet-title">Your workspaces</p>
              <ul className="ws-sheet-list">
                {workspaces.map((w) => {
                  const current = w.id === currentId;
                  return (
                    <li key={w.id}>
                      {current ? (
                        <button type="button" className="ws-option current" onClick={close} aria-current="true">
                          <WorkspaceIcon logo={w.logo_url} name={w.name} size={40} />
                          <span className="ws-option-text">
                            <b>{w.name}</b>
                            <span className="small muted">{w.role === "admin" ? "Admin" : "Editor"} · Current</span>
                          </span>
                          <span className="ws-check">
                            <Check aria-hidden="true" />
                          </span>
                        </button>
                      ) : (
                        <form action={switchWorkspace} onSubmit={() => setSwitching(w.id)}>
                          <input type="hidden" name="org_id" value={w.id} />
                          <button type="submit" className="ws-option" disabled={!!switching}>
                            <WorkspaceIcon logo={w.logo_url} name={w.name} size={40} />
                            <span className="ws-option-text">
                              <b>{w.name}</b>
                              <span className="small muted">
                                {switching === w.id ? "Switching…" : w.role === "admin" ? "Admin" : "Editor"}
                              </span>
                            </span>
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
                <li>
                  <Link href="/onboarding/details?new=1" className="ws-option">
                    <span className="ws-plus" aria-hidden="true">
                      <Plus />
                    </span>
                    <span className="ws-option-text">
                      <b>Create a new workspace</b>
                    </span>
                  </Link>
                </li>
              </ul>
              <Link href="/account" className="button secondary ws-footer">
                <Settings2 aria-hidden="true" /> Manage workspaces
              </Link>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
