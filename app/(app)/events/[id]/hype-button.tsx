"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { generateHypePlan } from "../hype-actions";

function Sparkle() {
  return (
    <span className="hype-sparkle" aria-hidden="true">
      <span className="ai-cap-icon" />
    </span>
  );
}

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button type="submit" className="hype-go" disabled={pending}>
        <Sparkle />
        {pending ? "Planning your content…" : label}
      </button>
      {pending && (
        <p className="small muted hype-wait" role="status">
          Checking what&apos;s trending and planning each post. This takes about a minute.
        </p>
      )}
    </>
  );
}

/** "Plan my content" button. Without the AI key it just says "coming soon". */
export function HypeButton({ eventId, enabled, label }: { eventId: string; enabled: boolean; label: string }) {
  const [toast, setToast] = useState(false);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (!enabled)
    return (
      <div className="hype-soon-wrap">
        <button type="button" className="hype-go" onClick={() => setToast(true)}>
          <Sparkle />
          {label}
        </button>
        {toast && (
          <div className="ai-cap-toast hype-toast" role="status">
            Campaign Studio+ coming soon
          </div>
        )}
      </div>
    );

  return (
    <form action={generateHypePlan} className="hype-form">
      <input type="hidden" name="event_id" value={eventId} />
      <Submit label={label} />
    </form>
  );
}
