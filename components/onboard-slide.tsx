"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Slides each onboarding page in: from the right when moving forward (Continue / Skip),
 * from the left when going Back. Remembers the last step in this tab to tell which way we went.
 */
export function OnboardSlide({ step, children }: { step: number; children: React.ReactNode }) {
  const [dir, setDir] = useState<"next" | "back">("next");
  useLayoutEffect(() => {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem("onboard-step") || 0);
      sessionStorage.setItem("onboard-step", String(step));
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- must decide before the first paint
    if (last > step) setDir("back");
  }, [step]);
  return <div className={`onboard-card card stack slide-${dir}`}>{children}</div>;
}
