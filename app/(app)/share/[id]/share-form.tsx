"use client";

import { Check, Copy, Download, ExternalLink, MessageCircle, Plus } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PlatformBadge } from "@/components/account-avatar";
import { addLinkLine, ENDING_MAX, fullMessage, linkLine, type SharedLink } from "@/lib/whatsapp";
import { saveEnding } from "../actions";

type Media = { url: string; video: boolean };

/** Phones can hand pictures straight to WhatsApp; computers mostly can't, so they get WhatsApp Web and a download. */
const canShareFiles = () => {
  try {
    return (
      // iPads call themselves Macs, but Macs have no touch screen.
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) &&
      !!navigator.canShare?.({ files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] })
    );
  } catch {
    return false;
  }
};
const never = () => () => {};

async function toFile(m: Media, n: number): Promise<File> {
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`media ${res.status}`);
  const blob = await res.blob();
  const type = blob.type || (m.video ? "video/mp4" : "image/jpeg");
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : m.video ? "mp4" : "jpg";
  return new File([blob], `post-${n + 1}.${ext}`, { type });
}

export function ShareForm({
  start,
  links,
  media,
  savedEnding,
}: {
  start: string;
  links: SharedLink[];
  media: Media[];
  savedEnding: string;
}) {
  const [message, setMessage] = useState(start);
  const [ending, setEnding] = useState(savedEnding);
  const [pasted, setPasted] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<string[]>([]);
  const [linkError, setLinkError] = useState<string | null>(null);
  // The first picture goes along by default. Videos are big, so those are the person's choice.
  const [picked, setPicked] = useState<number[]>(media[0] && !media[0].video ? [0] : []);
  const [files, setFiles] = useState<Record<number, File | "failed">>({});
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const kept = useRef(savedEnding);
  const phone = useSyncExternalStore(never, canShareFiles, () => true);

  // Pictures must be ready before the tap: phones only open the share menu straight after one.
  useEffect(() => {
    if (!phone) return;
    let stop = false;
    for (const i of picked) {
      if (files[i]) continue;
      toFile(media[i], i)
        .catch(() => "failed" as const)
        .then((f) => !stop && setFiles((all) => (all[i] ? all : { ...all, [i]: f })));
    }
    return () => {
      stop = true;
    };
  }, [phone, picked, files, media]);

  const text = fullMessage(message, ending);
  const missing = links.filter((l) => !l.url && !added.includes(l.label));
  const loading = phone && picked.some((i) => !files[i]);

  const keepEnding = () => {
    if (ending.trim() === kept.current.trim()) return;
    kept.current = ending;
    saveEnding(ending).catch(() => undefined);
  };
  /** Must run inside the tap, without waiting on anything first. */
  const copyText = () =>
    navigator.clipboard?.writeText(text).then(
      () => true,
      () => false,
    ) ?? Promise.resolve(false);

  async function copy() {
    keepEnding();
    if (await copyText()) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else setNote("Your phone didn't allow copying. Press and hold the message to copy it.");
  }

  async function share() {
    setNote(null);
    const ready = picked.map((i) => files[i]).filter((f): f is File => f instanceof File);
    const copying = copyText();
    let result: "shared" | "closed" | "problem" = "shared";
    try {
      await navigator.share(ready.length ? { files: ready, text } : { text });
    } catch (e) {
      result = (e as Error).name === "AbortError" ? "closed" : "problem";
    }
    const didCopy = await copying;
    keepEnding();
    if (result === "closed") return;
    if (result === "problem")
      setNote(
        didCopy
          ? "The share menu didn't open. Your message is copied, so you can paste it in WhatsApp."
          : "The share menu didn't open. Tap Copy message, then paste it in WhatsApp.",
      );
    else if (ready.length && didCopy)
      setNote("Did only the picture come through? Your message is already copied, so just paste it.");
  }

  function addLink(l: SharedLink) {
    const url = (pasted[l.label] ?? "").trim();
    if (!/^https:\/\/\S+\.\S+$/i.test(url)) {
      setLinkError(l.label);
      return;
    }
    setLinkError(null);
    setMessage((m) => addLinkLine(m, linkLine({ label: l.label, url })));
    setAdded((a) => [...a, l.label]);
  }

  return (
    <div className="share-grid">
      <section className="card stack">
        <div className="field">
          <label htmlFor="wa-message">Message</label>
          <textarea id="wa-message" rows={10} value={message} onChange={(e) => setMessage(e.target.value)} />
          <span className="hint">Changes here don&apos;t touch your real posts.</span>
        </div>

        {missing.map((l) => (
          <div key={l.label} className="field">
            <label htmlFor={`wa-${l.platform}`} className="share-missing">
              <PlatformBadge platform={l.platform} size={18} /> {l.label} link
            </label>
            <div className="input-row">
              <input
                id={`wa-${l.platform}`}
                type="url"
                inputMode="url"
                placeholder="Paste it here"
                value={pasted[l.label] ?? ""}
                aria-invalid={linkError === l.label || undefined}
                onChange={(e) => setPasted((p) => ({ ...p, [l.label]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink(l);
                  }
                }}
              />
              <button type="button" className="secondary" onClick={() => addLink(l)}>
                Add <Plus aria-hidden="true" />
              </button>
            </div>
            <span className={linkError === l.label ? "small danger-text" : "hint"}>
              {linkError === l.label
                ? "That doesn't look like a full link. It should start with https://"
                : `${l.label} didn't give us this link. Copy it from the app, or leave it out.`}
            </span>
          </div>
        ))}

        <div className="field">
          <label htmlFor="wa-ending">
            End every message with <span className="hint">Optional</span>
          </label>
          <input
            id="wa-ending"
            maxLength={ENDING_MAX}
            value={ending}
            placeholder="e.g. Kindly like, comment and share"
            onChange={(e) => setEnding(e.target.value)}
            onBlur={keepEnding}
          />
          <span className="hint">We&apos;ll remember this for your next post.</span>
        </div>
      </section>

      <section className="card stack">
        {media.length > 0 && (
          <fieldset className="field share-media">
            <legend>{media.some((m) => m.video) ? "Send with it" : "Pictures to send"}</legend>
            <div className="share-tiles">
              {media.map((m, i) => {
                const on = picked.includes(i);
                return (
                  <button
                    key={m.url}
                    type="button"
                    className={`share-tile${on ? " on" : ""}`}
                    aria-pressed={on}
                    aria-label={`${m.video ? "Video" : "Picture"} ${i + 1}`}
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== i) : [...p, i].sort((a, b) => a - b)))}
                  >
                    {m.video ? (
                      <video src={`${m.url}#t=0.5`} muted playsInline preload="metadata" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.url} alt="" />
                    )}
                    <span className="share-tick" aria-hidden="true">
                      <Check />
                    </span>
                  </button>
                );
              })}
            </div>
            {picked.some((i) => files[i] === "failed") && (
              <span className="small danger-text">A picture didn&apos;t load. You can still share the message.</span>
            )}
            {media[0].video && <span className="hint">Videos use more data. The links already lead to it.</span>}
          </fieldset>
        )}

        {note && (
          <p className="notice info" role="status">
            {note}
          </p>
        )}

        <div className="share-actions">
          {phone ? (
            <button type="button" onClick={share} disabled={loading || (!text && !picked.length)}>
              {loading ? "Getting it ready…" : "Share to WhatsApp"} <MessageCircle aria-hidden="true" />
            </button>
          ) : (
            <a
              className="button"
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              onClick={keepEnding}
            >
              Open WhatsApp <MessageCircle aria-hidden="true" />
            </a>
          )}
          <button type="button" className="secondary" onClick={copy}>
            {copied ? "Copied" : "Copy message"} {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </button>
          {!phone &&
            picked.map((i) => (
              <button
                key={i}
                type="button"
                className="secondary"
                onClick={async () => {
                  try {
                    const f = await toFile(media[i], i);
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(f);
                    a.download = f.name;
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(a.href), 10000);
                  } catch {
                    setNote("That didn't download. Please try again.");
                  }
                }}
              >
                Download {media[i].video ? "video" : "picture"}
                {media.length > 1 ? ` ${i + 1}` : ""} <Download aria-hidden="true" />
              </button>
            ))}
        </div>
        <p className="hint">
          {phone
            ? "Choose WhatsApp in the menu, then pick who gets it."
            : "Pick who gets it in WhatsApp, then attach the picture there."}
        </p>

        {links.some((l) => l.url) && (
          <div className="share-links">
            {links
              .filter((l) => l.url)
              .map((l) => (
                <a key={l.label} href={l.url!} target="_blank" rel="noreferrer" className="small">
                  <PlatformBadge platform={l.platform} size={18} /> View on {l.label}{" "}
                  <ExternalLink aria-hidden="true" />
                </a>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
