import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Shape } from "@/components/shapes";
import { hideSetupCard } from "./setup-actions";

export type SetupStep = { label: string; done: boolean; href?: string; hint?: string };

/** One "Finish setting up" card with a checklist, instead of separate reminders. */
export function SetupCard({ steps, compact = false }: { steps: SetupStep[]; compact?: boolean }) {
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  const next = steps.find((s) => !s.done && s.href);

  // Hidden: a slim bar that keeps the progress and goes straight to the next step.
  if (compact && next?.href) {
    return (
      <Link
        href={next.href}
        className="setup-bar"
        aria-label={`Finish setting up, ${done} of ${steps.length} done. Next: ${next.label}`}
      >
        <span className="setup-bar-text">
          <b>Finish setting up</b>
          <span className="small muted">
            {done} of {steps.length} done · Next: {next.label}
          </span>
          <span className="setup-progress" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </span>
        </span>
        <span className="setup-bar-go" aria-hidden="true">
          <ChevronRight />
        </span>
      </Link>
    );
  }

  return (
    <section className="card setup-card" aria-labelledby="setup-title">
      <Shape name="sparkle" className="deco-sun deco-twinkle setup-sparkle" />
      <div className="setup-head">
        <div className="stack-sm" style={{ gap: 2 }}>
          <h2 id="setup-title">Finish setting up</h2>
          <span className="small muted">
            {done} of {steps.length} done · {steps.length - done === 1 ? "one step" : `${steps.length - done} steps`} to
            go
          </span>
        </div>
        <form action={hideSetupCard}>
          <button type="submit" className="ghost small">
            Hide for now
          </button>
        </form>
      </div>
      <div
        className="setup-progress"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={done}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      <ol className="setup-list">
        {steps.map((s) => {
          const body = (
            <>
              <span className={`setup-check${s.done ? " done" : ""}`} aria-hidden="true">
                {s.done && <Check />}
              </span>
              <span className="setup-text">
                <span className="setup-label">{s.label}</span>
                {!s.done && s.hint && <span className="small muted">{s.hint}</span>}
              </span>
              {!s.done && s.href && <ChevronRight className="setup-go" aria-hidden="true" />}
            </>
          );
          return (
            <li key={s.label} className={s.done ? "done" : ""}>
              {s.done || !s.href ? (
                <span className="setup-row">
                  {body}
                  <span className="sr-only">{s.done ? " (done)" : ""}</span>
                </span>
              ) : (
                <Link href={s.href} className="setup-row">
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
