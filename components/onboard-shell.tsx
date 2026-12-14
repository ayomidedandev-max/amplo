import { APP_NAME } from "@/lib/brand";
import Link from "next/link";

const STEPS = ["Create account", "Set up your workspace", "Connect Instagram"];

/** Onboarding frame: steps list on the left (desktop), progress bar on top (phone). */
export function OnboardShell({ step, back, children }: { step: 2 | 3; back?: string; children: React.ReactNode }) {
  return (
    <div className="onboard">
      <aside className="steps">
        <div className="brand-name" style={{ fontSize: 22 }}>
          {APP_NAME}
        </div>
        <div className="stack-sm" style={{ gap: 2 }}>
          <span className="small muted">Getting set up</span>
          <span className="muted">About 3 minutes</span>
        </div>
        <ol>
          {STEPS.map((label, i) => {
            const n = i + 1;
            const cls = n < step ? "done" : n === step ? "current" : "";
            return (
              <li key={label} className={`step ${cls}`} aria-current={n === step ? "step" : undefined}>
                <span className="dot" aria-hidden="true">
                  {n < step ? "✓" : n}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      </aside>

      <header className="onboard-mobile-head">
        <div className="row" style={{ minHeight: 36 }}>
          {back ? (
            <Link href={back} className="muted">
              Back
            </Link>
          ) : (
            <span className="brand-name">{APP_NAME}</span>
          )}
          <span className="small muted">
            Step {step} of {STEPS.length}
          </span>
        </div>
        <div className="progress" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s} className={i + 1 <= step ? "on" : ""} />
          ))}
        </div>
      </header>

      <main className="onboard-main">
        <div className="onboard-card card stack">{children}</div>
      </main>
    </div>
  );
}
