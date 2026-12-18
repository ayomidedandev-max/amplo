import { ArrowLeft } from "lucide-react";
import { Logo } from "./logo";
import Link from "next/link";
import type { CSSProperties } from "react";
import { OnboardSlide } from "./onboard-slide";
import { OnboardDecor } from "./shapes";

export const ONBOARD_STEPS = [
  "Create account",
  "About you",
  "Your workspace",
  "Workspace icon",
  "Connect accounts",
  "Invite your team",
] as const;

/** Onboarding frame: steps list on the left (desktop), and a progress bar that fills as you go (all screens). */
export function OnboardShell({ step, back, children }: { step: number; back?: string; children: React.ReactNode }) {
  const total = ONBOARD_STEPS.length;
  const from = ((step - 1) / total) * 100;
  const to = (step / total) * 100;
  return (
    <div className="onboard">
      <OnboardDecor />
      <aside className="steps">
        <div className="brand-name">
          <Logo height={28} />
        </div>
        <div className="stack-sm" style={{ gap: 2 }}>
          <span className="small muted">Getting set up</span>
          <span className="muted">About 3 minutes</span>
        </div>
        <ol>
          {ONBOARD_STEPS.map((label, i) => {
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
            <Link href={back} className="back-link">
              <ArrowLeft aria-hidden="true" /> Back
            </Link>
          ) : (
            <span className="brand-name">
              <Logo height={22} />
            </span>
          )}
          <span className="small muted">
            Step {step} of {total}
          </span>
        </div>
      </header>

      <main className="onboard-main">
        <div className="onboard-col">
          <div
            className="onboard-bar"
            role="progressbar"
            aria-label="Setup progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={step}
            aria-valuetext={`Step ${step} of ${total}: ${ONBOARD_STEPS[step - 1]}`}
          >
            <span style={{ "--from": `${from}%`, "--to": `${to}%` } as CSSProperties} />
          </div>
          <div className="row desktop-only" style={{ marginBottom: 10 }}>
            {back ? (
              <Link href={back} className="back-link">
                <ArrowLeft aria-hidden="true" /> Back
              </Link>
            ) : (
              <span />
            )}
            <span className="small muted">
              Step {step} of {total} · {Math.round(to)}% done
            </span>
          </div>
          <OnboardSlide key={step} step={step}>
            {children}
          </OnboardSlide>
        </div>
      </main>
    </div>
  );
}
