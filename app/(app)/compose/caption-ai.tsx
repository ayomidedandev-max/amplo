"use client";

import { useEffect, useRef, useState } from "react";
import { suggestCaption } from "./ai-actions";

const BIG = "M10 1Q11.7 7.3 18 9Q11.7 10.7 10 17Q8.3 10.7 2 9Q8.3 7.3 10 1Z";
const SMALL = "M18.5 12.5Q19.3 15.7 22.5 16.5Q19.3 17.3 18.5 20.5Q17.7 17.3 14.5 16.5Q17.7 15.7 18.5 12.5Z";

/** Makes a small JPEG copy of the first photo for Claude to look at. Returns null if it can't. */
async function thumbnail(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    return null;
  }
}

/** The AI button in the corner of the Caption box, and the little "what should it sound like?" box. */
export function CaptionAI({
  enabled,
  current,
  platforms,
  imageUrl,
  onCaption,
}: {
  enabled: boolean;
  current: string;
  platforms: string[];
  imageUrl: string | null;
  onCaption: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const away = (e: PointerEvent) => {
      if (!busy && box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !busy && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, busy]);

  async function write() {
    setBusy(true);
    setError(null);
    const res = await suggestCaption({ note, current, platforms, image: await thumbnail(imageUrl) });
    setBusy(false);
    if (res.ok) {
      onCaption(res.caption);
      setOpen(false);
    } else if (res.soon) {
      setOpen(false);
      setToast(true);
    } else setError(res.message);
  }

  return (
    <div className="ai-cap" ref={box}>
      <button
        type="button"
        className="ai-cap-btn"
        aria-label="Write a caption with AI"
        aria-expanded={open}
        title="Write with AI"
        onClick={() => (enabled ? setOpen((o) => !o) : setToast(true))}
      >
        {/* White outline underneath, moving gradient sparkle on top */}
        <svg className="ai-cap-outline" viewBox="0 0 24 24" aria-hidden="true">
          <g fill="#fff" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round">
            <path d={BIG} />
            <path d={SMALL} />
          </g>
        </svg>
        <span className="ai-cap-icon" aria-hidden="true" />
      </button>

      {toast && (
        <div className="ai-cap-toast" role="status">
          AI captions coming soon
        </div>
      )}

      {open && (
        <div className="ai-cap-pop" role="dialog" aria-label="Write a caption with AI">
          <label htmlFor="ai-note" className="ai-cap-title">
            What should the caption sound like?
          </label>
          <textarea
            id="ai-note"
            ref={field}
            rows={3}
            maxLength={400}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) write();
            }}
            placeholder="e.g. Fun and short. Invite everyone to our end-of-year party on Friday."
          />
          {current.trim() && <p className="hint">Your draft is used as a starting point and will be replaced.</p>}
          {error && <p className="ai-cap-error">{error}</p>}
          <div className="ai-cap-actions">
            <button type="button" className="ghost small" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="button small" onClick={write} disabled={busy}>
              {busy ? "Writing…" : current.trim() ? "Rewrite" : "Write caption"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
