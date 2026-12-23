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
    let stop = false;
    let t = 0;
    (async () => {
      // Wait for the opening animation itself to end (it starts later on a slow connection), then for the page.
      const splash = document.querySelector(".splash");
      await Promise.allSettled(splash?.getAnimations().map((a) => a.finished) ?? []);
      if (document.readyState !== "complete")
        await new Promise((done) => window.addEventListener("load", done, { once: true }));
      if (stop) return;
      t = window.setTimeout(() => {
        const d = dialog.current;
        if (!d || d.open || document.querySelector("dialog[open]")) return;
        d.showModal();
        title.current?.focus({ preventScroll: true });
      }, 900);
    })();
    return () => {
      stop = true;
      window.clearTimeout(t);
    };
  }, [hideKey]);

  if (gone) return null;

  // The X, Escape or a tap outside: hide it for this visit only.
  const later = () => {
    try {
      sessionStorage.setItem(hideKey, "1");
    } catch {}
  };
  // Slides back down off the screen, then closes.
  const leave = async () => {
    const d = dialog.current;
    if (!d?.open || d.classList.contains("leaving")) return;
    d.classList.add("leaving");
    await Promise.allSettled(d.getAnimations().map((a) => a.finished));
    d.close();
    d.classList.remove("leaving");
  };
  const [big, small] = ART[o.tone];

  return (
    <dialog
      ref={dialog}
      className={`occasion occasion-${o.tone}`}
      aria-labelledby="occasion-title"
      onClose={later}
      onCancel={(e) => {
        e.preventDefault();
        if (!scheduling) leave();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !scheduling) leave();
      }}
    >
      <div className="occasion-art" aria-hidden="true">
        <Shape name={big} className="occasion-big" />
        <Shape name={small} className="occasion-small" />
        <span className="occasion-count">{o.countdown}</span>
      </div>
      <button type="button" className="occasion-close" aria-label="Close" onClick={leave}>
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
              leave().then(() => setGone(true));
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
