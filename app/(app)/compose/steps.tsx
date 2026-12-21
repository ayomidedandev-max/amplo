"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

export type Step = 1 | 2 | 3;
export const STEP_NAMES: Record<Step, string> = { 1: "Media", 2: "Caption", 3: "Time" };

const fromHash = (): Step => {
  const m = /^#step-([123])$/.exec(window.location.hash);
  return m ? (Number(m[1]) as Step) : 1;
};

/**
 * New post is three short steps on phones (desktop shows everything at once, see .compose-step in globals.css).
 * Each step forward is a history entry, so the phone's own back swipe goes back a step instead of losing the post.
 */
export function useSteps(check: (leaving: Step) => string | null) {
  const [step, setStep] = useState<Step>(1);
  const [back, setBack] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const now = useRef<Step>(1);

  const show = useCallback((to: Step) => {
    if (to === now.current) return;
    setBack(to < now.current);
    now.current = to;
    setStep(to);
    setError(null);
    window.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onPop = () => show(fromHash());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show]);

  const go = (to: Step) => {
    const from = now.current;
    if (to === from) return;
    // Going forward, each step on the way has to be ready.
    for (let s = from; s < to; s++) {
      const problem = check(s as Step);
      if (problem) {
        if (s !== from) show(s as Step);
        return setError(problem);
      }
    }
    if (to > from) window.history.pushState(null, "", `#step-${to}`);
    else window.history.replaceState(null, "", `#step-${to}`);
    show(to);
  };

  return { step, back, error, go, top };
}

export function StepBar({ step, go }: { step: Step; go: (s: Step) => void }) {
  return (
    <ol className="step-bar" aria-label="Steps">
      {([1, 2, 3] as Step[]).map((n) => (
        <li key={n} className={n === step ? "on" : n < step ? "done" : undefined}>
          <button type="button" onClick={() => go(n)} aria-current={n === step ? "step" : undefined}>
            <span className="step-num">{n < step ? <Check aria-hidden="true" /> : n}</span>
            {STEP_NAMES[n]}
          </button>
        </li>
      ))}
    </ol>
  );
}
