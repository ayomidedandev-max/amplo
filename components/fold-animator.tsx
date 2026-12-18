"use client";

import { useEffect } from "react";

/**
 * Makes every Show/Hide section (details.fold) slide open and closed instead of popping.
 * One listener for the whole app; skipped when the phone asks for less motion.
 */
export function FoldAnimator() {
  useEffect(() => {
    const running = new WeakMap<HTMLElement, Animation>();

    const onClick = (e: MouseEvent) => {
      const summary = (e.target as HTMLElement).closest("summary");
      const details = summary?.parentElement;
      if (!summary || !(details instanceof HTMLDetailsElement) || !details.classList.contains("fold")) return;
      if (summary !== details.querySelector(":scope > summary")) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      e.preventDefault();

      running.get(details)?.cancel();
      const start = details.offsetHeight;
      const opening = !details.open;
      let end: number;
      if (opening) {
        details.open = true;
        end = details.offsetHeight;
      } else {
        const cs = getComputedStyle(details);
        end =
          summary.offsetHeight +
          parseFloat(cs.paddingTop) +
          parseFloat(cs.paddingBottom) +
          parseFloat(cs.borderTopWidth) +
          parseFloat(cs.borderBottomWidth);
      }

      details.style.overflow = "hidden";
      const anim = details.animate([{ height: `${start}px` }, { height: `${end}px` }], {
        duration: Math.min(450, 220 + Math.abs(end - start) * 0.25),
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
      running.set(details, anim);
      // the content fades in as it slides down
      if (opening) {
        details.querySelectorAll<HTMLElement>(":scope > :not(summary)").forEach((el) =>
          el.animate(
            [
              { opacity: 0, transform: "translateY(-6px)" },
              { opacity: 1, transform: "none" },
            ],
            {
              duration: 320,
              easing: "ease-out",
            },
          ),
        );
      }
      anim.onfinish = () => {
        if (!opening) details.open = false;
        details.style.overflow = "";
        running.delete(details);
      };
      anim.oncancel = () => {
        details.style.overflow = "";
      };
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
