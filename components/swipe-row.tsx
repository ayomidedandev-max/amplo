"use client";

import { Trash2 } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

const WIDTH = 76;
const LEARNED = "amplo-swiped";
const OPENED = "amplo-swipe-open";

/**
 * A list row that hides its delete button. On a phone, swipe the row sideways and the button appears beside it;
 * with a mouse or keyboard, it shows when the row is pointed at or focused. Swiping never deletes by itself.
 */
export function SwipeRow({
  as: Tag = "li",
  className = "",
  bodyClassName = "",
  action,
  fields,
  label,
  icon,
  stays,
  children,
}: {
  as?: "li" | "div";
  className?: string;
  bodyClassName?: string;
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  /** What the button does, in words, for screen readers. */
  label: string;
  icon?: ReactNode;
  /** The row changes instead of going away (like Disconnect). */
  stays?: boolean;
  children: ReactNode;
}) {
  const row = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<-1 | 0 | 1>(0);
  const [busy, start] = useTransition();
  const drag = useRef<{ x: number; y: number; base: number; now: number; on: boolean } | null>(null);
  const swallow = useRef(false);

  const place = (x: number, moving: boolean) => {
    const r = row.current;
    const b = body.current;
    if (!r || !b) return;
    b.style.transition = moving ? "none" : "";
    b.style.transform = x ? `translateX(${x}px)` : "";
    r.style.setProperty("--swipe", String(Math.min(1, Math.abs(x) / WIDTH)));
    if (x) r.dataset.side = x > 0 ? "left" : "right";
  };
  const settle = (to: -1 | 0 | 1) => {
    setOpen(to);
    place(to * WIDTH, false);
    if (!to) return;
    try {
      localStorage.setItem(LEARNED, "1");
    } catch {}
    window.dispatchEvent(new CustomEvent(OPENED, { detail: row.current }));
  };

  // One row open at a time; a tap anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const shut = () => {
      setOpen(0);
      place(0, false);
    };
    const other = (e: Event) => (e as CustomEvent).detail !== row.current && shut();
    const outside = (e: Event) => !row.current?.contains(e.target as Node) && shut();
    window.addEventListener(OPENED, other);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener(OPENED, other);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  const onPointerDown = (e: PointerEvent) => {
    swallow.current = false;
    // The screen's left edge belongs to the phone's own "go back" swipe.
    if (e.pointerType === "mouse" || busy || e.clientX < 24) return;
    drag.current = { x: e.clientX, y: e.clientY, base: open * WIDTH, now: open * WIDTH, on: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null; // they're scrolling
        return;
      }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      d.on = true;
      row.current?.setPointerCapture(e.pointerId);
    }
    let x = d.base + dx;
    if (d.base > 0) x = Math.max(0, x);
    if (d.base < 0) x = Math.min(0, x);
    const over = Math.abs(x) - WIDTH;
    d.now = over > 0 ? Math.sign(x) * (WIDTH + over * 0.25) : x;
    place(d.now, true);
  };
  const onPointerEnd = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    swallow.current = true;
    if (e.type === "pointercancel") return settle(0);
    settle(Math.abs(d.now) > WIDTH / 2 ? (d.now > 0 ? 1 : -1) : 0);
  };
  // A swipe that ends on a link or button isn't a tap on it, and tapping an open row only closes it.
  const onClickCapture = (e: MouseEvent) => {
    if (!body.current?.contains(e.target as Node)) return;
    if (!swallow.current && !open) return;
    e.preventDefault();
    e.stopPropagation();
    if (!swallow.current) settle(0);
    swallow.current = false;
  };

  function run() {
    const r = row.current;
    if (!r || busy) return;
    const data = new FormData();
    for (const [k, v] of Object.entries(fields)) data.set(k, v);
    settle(0);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fold = stays
      ? null
      : r.animate(
          [
            { height: `${r.offsetHeight}px`, opacity: 1, overflow: "hidden" },
            { height: "0px", opacity: 0, overflow: "hidden" },
          ],
          { duration: calm ? 0 : 260, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
        );
    start(async () => {
      try {
        await action(data);
      } finally {
        // Still in the list after that? Then it wasn't deleted, so bring it back.
        window.setTimeout(() => fold?.cancel(), 1500);
      }
    });
  }

  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        row.current = el;
      }}
      className={`swipe ${className}`.trim()}
      data-open={open !== 0 || undefined}
      aria-busy={busy || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={onClickCapture}
    >
      <div ref={body} className={`swipe-body ${bodyClassName}`.trim()}>
        {children}
      </div>
      <button type="button" className="swipe-delete" aria-label={label} title={label} disabled={busy} onClick={run}>
        {icon ?? <Trash2 aria-hidden="true" />}
      </button>
    </Tag>
  );
}

const watch = (cb: () => void) => {
  window.addEventListener(OPENED, cb);
  return () => window.removeEventListener(OPENED, cb);
};
const needsHint = () => {
  try {
    return window.matchMedia("(hover: none)").matches && !localStorage.getItem(LEARNED);
  } catch {
    return false;
  }
};

/** Tells people on phones about swiping, until they've done it once. */
export function SwipeHint({ children }: { children: ReactNode }) {
  const show = useSyncExternalStore(watch, needsHint, () => false);
  return show ? <p className="small muted swipe-hint">{children}</p> : null;
}
