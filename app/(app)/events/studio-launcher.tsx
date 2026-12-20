"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { GOALS } from "@/lib/hype";
import { EventFields } from "./event-fields";
import { createStudioCampaign, type StudioState } from "./hype-actions";

const KINDS = [
  "Reels and TikToks",
  "Carousels",
  "Graphics and flyers",
  "Stories",
  "Polls and Q&As",
  "Behind the scenes",
  "Speaker or guest spotlights",
  "Live coverage on the day",
];

function Sparkle() {
  return (
    <span className="hype-sparkle" aria-hidden="true">
      <span className="ai-cap-icon" />
    </span>
  );
}

/** The Campaign Studio+ card on the Events page and its pop-up. Without the AI key it just says "coming soon". */
export function StudioLauncher({ enabled, minDate }: { enabled: boolean; minDate: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [toast, setToast] = useState(false);
  const [state, action, pending] = useActionState<StudioState, FormData>(createStudioCampaign, { status: "idle" });

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const open = () => (enabled ? dialog.current?.showModal() : setToast(true));

  return (
    <section className="card studio-card">
      <div className="studio-card-text">
        <span className="studio-badge">
          <Sparkle /> Campaign Studio+
        </span>
        <h2>Not sure what to post for your event?</h2>
        <p className="muted">
          Tell Campaign Studio+ about it and get a full content plan: what to post and when, Reels, graphics and polls,
          what to film or design and at what size, captions, hashtags and what&apos;s trending right now.
        </p>
      </div>
      <div className="studio-card-cta">
        <button type="button" className="hype-go" onClick={open}>
          <Sparkle /> Plan with Campaign Studio+
        </button>
        {toast && (
          <div className="ai-cap-toast hype-toast" role="status">
            Campaign Studio+ coming soon
          </div>
        )}
      </div>

      <dialog ref={dialog} className="studio-dialog" aria-labelledby="studio-title">
        <form action={action} className="stack">
          <div className="studio-dialog-head">
            <h2 id="studio-title">Plan with Campaign Studio+</h2>
            <button
              type="button"
              className="ghost small"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
              disabled={pending}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <p className="small muted">The more you share, the better the plan. Only the name and date are needed.</p>

          <EventFields minDate={minDate} />

          <label className="field">
            <span>
              Who is it for? <span className="hint">Optional</span>
            </span>
            <input
              name="audience"
              maxLength={200}
              placeholder="e.g. Final-year law students and young lawyers in Lagos"
            />
          </label>
          <label className="field">
            <span>
              Main goal <span className="hint">Optional</span>
            </span>
            <select name="goal" defaultValue="">
              <option value="">Choose one</option>
              {GOALS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>
              Vibe <span className="hint">Optional</span>
            </span>
            <input name="vibe" maxLength={120} placeholder="e.g. Fun and youthful, formal, faith-based" />
          </label>
          <label className="field">
            <span>
              What do you have to work with? <span className="hint">Optional</span>
            </span>
            <textarea
              name="assets"
              maxLength={500}
              rows={3}
              placeholder="e.g. Two guest speakers, a sponsor, photos from last year, a small budget for a video shoot"
            />
          </label>
          <fieldset className="field">
            <legend>
              What kinds of posts do you want? <span className="hint">Optional</span>
            </legend>
            <div className="chip-picks">
              {KINDS.map((k) => (
                <label key={k} className="chip-pick">
                  <input type="checkbox" name="kinds" value={k} />
                  <span>{k}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {state.status === "error" && (
            <p className="notice error" role="alert">
              {state.message}
            </p>
          )}
          <div className="studio-dialog-foot">
            {pending && (
              <p className="small muted" role="status">
                Checking what&apos;s trending and planning each post. This takes about a minute.
              </p>
            )}
            <button type="submit" className="hype-go" disabled={pending}>
              <Sparkle /> {pending ? "Planning your campaign…" : "Plan my campaign"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
