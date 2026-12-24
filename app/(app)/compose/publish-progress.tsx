"use client";

import { Shape } from "@/components/shapes";
import confetti from "canvas-confetti";
import { Check, ExternalLink, MessageCircle, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccountAvatar } from "@/components/account-avatar";
import { PLATFORM_NAME } from "@/lib/platforms";
import type { PublishResult } from "@/lib/publisher";
import { finishPublishing, pollStep, publishStep, type PublishStep } from "./actions";

type Phase = "waiting" | "working" | "processing" | "done" | "failed";
type Row = PublishStep & { phase: Phase; error?: string; permalink?: string | null };

const POLL_MS = 5000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "Post now": publishes to each account in turn, one progress bar per account, confetti when all are done. */
export function PublishProgress({
  steps,
  postIds,
  note,
}: {
  steps: PublishStep[];
  postIds: string[];
  note?: string | null;
}) {
  const [rows, setRows] = useState<Row[]>(() => steps.map((s) => ({ ...s, phase: "waiting" })));
  const [finished, setFinished] = useState(false);
  const started = useRef(false);

  const update = (variantId: string, r: PublishResult | Partial<Row>) =>
    setRows((all) =>
      all.map((row) => {
        if (row.variantId !== variantId) return row;
        if ("ok" in r) {
          const phase: Phase = !r.ok ? "failed" : r.processing ? "processing" : "done";
          return { ...row, phase, error: r.error, permalink: r.permalink };
        }
        return { ...row, ...r };
      }),
    );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const waiting: Promise<void>[] = [];
      for (const step of steps) {
        update(step.variantId, { phase: "working" });
        // At least a moment per account, so each bar visibly fills even when posting is instant.
        const [result] = await Promise.all([
          publishStep(step.variantId).catch((e: unknown): PublishResult => ({
            username: step.name,
            ok: false,
            error: (console.error(e), "We lost the connection. Check Home before trying again, in case it went out."),
          })),
          sleep(1400),
        ]);
        update(step.variantId, result);
        // Videos and TikTok finish in the background: keep checking while we move on to the next account.
        if (result.ok && result.processing)
          waiting.push(
            (async () => {
              for (;;) {
                await sleep(POLL_MS);
                const r = await pollStep(step.variantId).catch(() => null);
                if (r && !(r.ok && r.processing)) {
                  update(step.variantId, r);
                  return;
                }
              }
            })(),
          );
      }
      await Promise.all(waiting);
      await finishPublishing(postIds).catch(() => undefined);
      setFinished(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allOk = finished && rows.every((r) => r.phase === "done");
  const anyFailed = rows.some((r) => r.phase === "failed");
  const stillProcessing = rows.some((r) => r.phase === "processing");

  useEffect(() => {
    if (!allOk) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const burst = (x: number) =>
      confetti({
        particleCount: 90,
        spread: 75,
        startVelocity: 45,
        origin: { x, y: 0.7 },
        disableForReducedMotion: true,
      });
    burst(0.3);
    setTimeout(() => burst(0.7), 250);
  }, [allOk]);

  const title = !finished
    ? "Sending it out…"
    : allOk
      ? "It's live!"
      : anyFailed && rows.some((r) => r.phase === "done")
        ? "Almost! It didn't reach every account"
        : "That one didn't make it out";

  return (
    <div className="page">
      <section className={`card stack publish-card${allOk ? " celebrate" : ""}`} aria-live="polite">
        {allOk && (
          <>
            <Shape name="wave-rings" className="deco-violet publish-waves" />
            <Shape name="blob-2" className="deco-sun publish-blob" />
            <Shape name="sparkle" className="deco-coral deco-twinkle publish-sparkle" />
          </>
        )}
        <div className="stack-sm" style={{ textAlign: "center" }}>
          {allOk && (
            <span className="publish-badge" aria-hidden="true">
              <Check />
            </span>
          )}
          <h1>{title}</h1>
          {!finished && <p className="muted small">Posting to each account in turn. Keep this page open.</p>}
          {allOk && <p className="muted">Your post is out on every account. Nice work.</p>}
        </div>

        <ul className="publish-list">
          {rows.map((r) => (
            <li key={r.variantId} className={`publish-row ${r.phase}`}>
              <AccountAvatar platform={r.platform} username={r.name} avatarUrl={r.avatarUrl} size={44} />
              <div className="publish-body">
                <div className="row" style={{ gap: 8 }}>
                  <b>
                    {r.name}
                    {r.isStory && <span className="muted"> · Story</span>}
                  </b>
                  <span className="publish-state">
                    {r.phase === "waiting" && "Waiting"}
                    {r.phase === "working" && "Posting…"}
                    {r.phase === "processing" && `${PLATFORM_NAME[r.platform] ?? "It"} is processing…`}
                    {r.phase === "done" && (
                      <>
                        <Check aria-hidden="true" /> Posted
                      </>
                    )}
                    {r.phase === "failed" && (
                      <>
                        <X aria-hidden="true" /> Failed
                      </>
                    )}
                  </span>
                </div>
                <div
                  className="publish-bar"
                  role="progressbar"
                  aria-label={`${r.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={r.phase === "done" || r.phase === "failed" ? 100 : r.phase === "waiting" ? 0 : 50}
                >
                  <span />
                </div>
                {r.phase === "failed" && r.error && <p className="small danger-text">{r.error}</p>}
                {r.phase === "done" && r.permalink && (
                  <a href={r.permalink} target="_blank" rel="noreferrer" className="small">
                    View post <ExternalLink aria-hidden="true" style={{ width: 13, height: 13, verticalAlign: -2 }} />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>

        {stillProcessing && (
          <p className="small muted" style={{ textAlign: "center" }}>
            Videos can take a few minutes. You can leave this page; we&apos;ll notify you when it&apos;s done.
          </p>
        )}
        {note && <p className="notice info">{note}</p>}

        {(finished || stillProcessing) && (
          <div className="row-start" style={{ justifyContent: "center" }}>
            {finished && rows.some((r) => r.phase === "done") && (
              <Link href={`/share/${postIds[0]}`} className="button">
                Share to WhatsApp <MessageCircle aria-hidden="true" />
              </Link>
            )}
            <Link href="/home" className="button secondary">
              Back to Home
            </Link>
            <a href="/compose" className="button secondary">
              Write another post <Plus aria-hidden="true" />
            </a>
          </div>
        )}
      </section>
    </div>
  );
}
