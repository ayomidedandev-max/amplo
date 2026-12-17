"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";

/**
 * Each onboarding page slides in: from the right going forward (Continue / Skip), from the left going Back.
 * While the next page loads, a soft cover with a spinner sits over the screen so the tap clearly registered.
 */
export function OnboardSlide({ step, children }: { step: number; children: React.ReactNode }) {
  const [dir, setDir] = useState<"next" | "back">("next");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useLayoutEffect(() => {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem("onboard-step") || 0);
      sessionStorage.setItem("onboard-step", String(step));
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- must decide before the first paint
    if (last > step) setDir("back");
  }, [step]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      if (timer) clearInterval(timer);
      setLoading(false);
    };

    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search))
        return;
      setLoading(true);
      // Pages inside the app are usually preloaded and would switch instantly; hold the cover briefly so the
      // tap feels acknowledged, then move on. Sign-in links (/api/...) leave the app, so just let them go.
      if (!url.pathname.startsWith("/api/")) {
        e.preventDefault();
        e.stopPropagation(); // keep Next's own link handler from switching pages instantly
        setTimeout(() => router.push(url.pathname + url.search), 450);
      }
    }

    function onSubmit(e: SubmitEvent) {
      const form = e.target as HTMLFormElement;
      if (e.defaultPrevented || form.hasAttribute("data-no-cover")) return;
      setLoading(true);
      // If the form stays on this page (e.g. it showed an error), lift the cover once its button is usable again.
      const button = (e.submitter ?? form.querySelector("button[type=submit]")) as HTMLButtonElement | null;
      let sawBusy = false;
      const started = Date.now();
      if (timer) clearInterval(timer);
      timer = setInterval(() => {
        if (!form.isConnected) return stop();
        if (button?.disabled) sawBusy = true;
        else if (sawBusy) stop();
        if (Date.now() - started > 20000) stop();
      }, 120);
    }

    // Coming back with the browser's Back button can restore a page with the cover still showing.
    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted) stop();
    }

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [router]);

  return (
    <>
      <div className={`onboard-card card stack slide-${dir}`}>{children}</div>
      {loading && (
        <div className="onboard-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span className="sr-only">Loading the next step…</span>
        </div>
      )}
    </>
  );
}
