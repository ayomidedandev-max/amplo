"use client";

import confetti from "canvas-confetti";
import { CalendarCheck, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { Shape } from "@/components/shapes";

const BRAND = ["#6C3BFF", "#FF5A5F", "#FFC93C", "#A68BFF"];

/** "You're all set": the same celebration as "It's live!", in brand colours. */
export function ScheduledDone({
  title,
  message,
  extra,
  backHref,
  backLabel,
}: {
  title: string;
  message: ReactNode;
  extra?: ReactNode;
  backHref: string;
  backLabel: string;
}) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const burst = (x: number) =>
      confetti({
        particleCount: 80,
        spread: 75,
        startVelocity: 42,
        origin: { x, y: 0.7 },
        colors: BRAND,
        disableForReducedMotion: true,
      });
    burst(0.3);
    const t = window.setTimeout(() => burst(0.7), 250);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="page">
      <section className="card stack publish-card celebrate" aria-live="polite">
        <Shape name="wave-rings" className="deco-violet publish-waves" />
        <Shape name="blob-2" className="deco-sun publish-blob" />
        <Shape name="sparkle" className="deco-coral deco-twinkle publish-sparkle" />
        <div className="stack-sm" style={{ textAlign: "center", justifyItems: "center" }}>
          <span className="publish-badge scheduled-badge" aria-hidden="true">
            <CalendarCheck />
          </span>
          <h1>{title}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {message}
          </p>
        </div>
        {extra}
        <div className="row-start" style={{ justifyContent: "center" }}>
          <a href="/compose" className="button">
            <Plus aria-hidden="true" />
            Write another post
          </a>
          <Link href={backHref} className="button secondary">
            {backLabel}
          </Link>
        </div>
      </section>
    </div>
  );
}
