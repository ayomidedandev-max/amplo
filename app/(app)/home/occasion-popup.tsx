"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CalendarPlus, X } from "lucide-react";
import { Shape, type ShapeName } from "@/components/shapes";
import type { OccasionPrompt, OccasionTone } from "@/lib/occasions";
import { answerOccasion } from "./occasion-actions";

const ART: Record<OccasionTone, [ShapeName, ShapeName]> = {
  party: ["burst", "sparkle"],
  love: ["blob-2", "sparkle"],
  nation: ["waves", "sparkle"],
  calm: ["half-circle", "half-circle"],
};

/** Slides up on Home when a holiday is close: schedule a post for it, or skip it for good. */
export function OccasionPopup({ occasion: o }: { occasion: OccasionPrompt }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [scheduling, startSchedule] = useTransition();
  const [, startSkip] = useTransition();
  const [gone, setGone] = useState(false);
  const hideKey = `amplo-occasion-${o.key}-${o.date}`;

  useEffect(() => {
    try {
      if (sessionStorage.getItem(hideKey)) return;
    } catch {}
    // Let the opening animation finish first.
    const splash = !document.documentElement.classList.contains("no-splash");
    const wait = splash ? Math.max(700, 3000 - performance.now()) : 700;
    const t = window.setTimeout(() => {
      const d = dialog.current;
      if (!d || d.open || document.querySelector("dialog[open]")) return;
      d.showModal();
      title.current?.focus({ preventScroll: true });
    }, wait);
    return () => window.clearTimeout(t);
  }, [hideKey]);

  if (gone) return null;

  // The X, Escape or a tap outside: hide it for this visit only.
  const later = () => {
    try {
      sessionStorage.setItem(hideKey, "1");
    } catch {}
  };
  const [big, small] = ART[o.tone];

  return (
    <dialog
      ref={dialog}
      className={`occasion occasion-${o.tone}`}
      aria-labelledby="occasion-title"
      onClose={later}
      onClick={(e) => {
        if (e.target === dialog.current && !scheduling) dialog.current.close();
      }}
    >
      <div className="occasion-art" aria-hidden="true">
        <Shape name={big} className="occasion-big" />
        <Shape name={small} className="occasion-small" />
        <span className="occasion-count">{o.countdown}</span>
      </div>
      <button type="button" className="occasion-close" aria-label="Close" onClick={() => dialog.current?.close()}>
        <X aria-hidden="true" />
      </button>
      <div className="occasion-body">
        <p className="occasion-when">
          {o.name}
          <span>{o.moon ? `Expected around ${o.day}` : o.day}</span>
        </p>
        <h2 id="occasion-title" ref={title} tabIndex={-1}>
          {o.title}
        </h2>
        <p className="occasion-text">{o.text}</p>
        {o.moon && (
          <p className="small muted occasion-text">The date depends on the moon. Check it before you schedule.</p>
        )}
        <div className="occasion-actions">
          <button
            type="button"
            disabled={scheduling}
            onClick={() => startSchedule(() => answerOccasion(o.key, o.date, true))}
          >
            {scheduling ? "Opening…" : "Schedule a post"}
            <CalendarPlus aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ghost"
            disabled={scheduling}
            onClick={() => {
              dialog.current?.close();
              setGone(true);
              startSkip(() => answerOccasion(o.key, o.date, false));
            }}
          >
            Not this time
          </button>
        </div>
      </div>
    </dialog>
  );
}
