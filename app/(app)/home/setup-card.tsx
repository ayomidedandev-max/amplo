import { ChevronRight } from "lucide-react";
import Link from "next/link";

export type SetupStep = { label: string; done: boolean; href?: string };

/** "Finish setting up": a slim progress bar that goes straight to the next unfinished step. */
export function SetupCard({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done && s.href);
  if (!next?.href) return null;
  const pct = Math.round((done / steps.length) * 100);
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
