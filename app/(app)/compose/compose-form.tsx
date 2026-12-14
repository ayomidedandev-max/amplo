"use client";

import Link from "next/link";
import { Clock, Eye, EyeOff, ImagePlus, Plus, Send, X, Zap } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { savePost, startUpload, type ComposeState } from "./actions";
import { SchedulePicker, type Favorites } from "./schedule-picker";

type Account = { id: string; username: string };
const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MIN_RATIO = 0.8; // Instagram's tallest allowed shape (4:5)
const MAX_RATIO = 1.91; // and widest (1.91:1)

type Photo = { url: string; name: string; size: number; ratio: number | null };
type Upload =
  | { state: "idle" }
  | { state: "uploading"; progress: number }
  | { state: "done"; path: string }
  | { state: "error"; message: string };

/** Sends the file straight to storage with a progress callback. */
function putWithProgress(url: string, file: File, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`));
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(file);
  });
}

export function ComposeForm({
  accounts,
  timeZone,
  minLocal,
  favorites,
}: {
  accounts: Account[];
  timeZone: string;
  minLocal: string;
  favorites: Favorites;
}) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(savePost, { status: "idle" });
  const [selected, setSelected] = useState<string[]>(accounts.slice(0, 1).map((a) => a.id));
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [upload, setUpload] = useState<Upload>({ state: "idle" });
  const [fit, setFit] = useState<"crop" | "fit">("crop");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [showPreview, setShowPreview] = useState(false);

  const fullCaption = useMemo(() => [caption.trim(), tags.join(" ")].filter(Boolean).join("\n\n"), [caption, tags]);
  const outOfRange = !!photo?.ratio && (photo.ratio < MIN_RATIO || photo.ratio > MAX_RATIO);
  // What Instagram will actually show: natural shape if allowed, otherwise the nearest allowed shape.
  const previewRatio = photo?.ratio ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, photo.ratio)) : 0.8;
  const uploading = upload.state === "uploading";

  const choosePhoto = async (f: File | undefined) => {
    if (!f) return;
    if (!ACCEPTED.includes(f.type)) {
      setUpload({ state: "error", message: "Use a JPG, PNG or WebP photo. Videos are coming soon." });
      return;
    }
    if (f.size > MAX_BYTES) {
      setUpload({ state: "error", message: "That photo is over 50 MB. Choose a smaller one." });
      return;
    }
    const url = URL.createObjectURL(f);
    setPhoto({ url, name: f.name, size: f.size, ratio: null });
    const img = new Image();
    img.onload = () =>
      setPhoto((p) => (p && p.url === url ? { ...p, ratio: img.naturalWidth / img.naturalHeight } : p));
    img.src = url;
    setUpload({ state: "uploading", progress: 0 });
    const ticket = await startUpload(f.type, f.size);
    if (!ticket.ok) {
      setUpload({ state: "error", message: ticket.message });
      return;
    }
    try {
      await putWithProgress(ticket.signedUrl, f, (progress) => setUpload({ state: "uploading", progress }));
      setUpload({ state: "done", path: ticket.path });
    } catch (err) {
      setUpload({ state: "error", message: err instanceof Error ? err.message : "Upload failed." });
    }
  };
  const over = fullCaption.length > 2200;
  const previewAccount = accounts.find((a) => selected.includes(a.id)) ?? accounts[0];

  const addTags = (raw: string) => {
    const next = raw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#*/, "").replace(/[^\p{L}\p{N}_]/gu, ""))
      .filter(Boolean)
      .map((t) => `#${t}`);
    if (next.length) setTags((prev) => Array.from(new Set([...prev, ...next])).slice(0, 30));
    setTagDraft("");
  };

  if (state.status === "scheduled" || state.status === "published") {
    const allOk = state.status === "scheduled" || state.results.every((r) => r.ok);
    return (
      <div className="page">
        <section className="card stack" style={{ maxWidth: 560 }}>
          <h1>{state.status === "scheduled" ? "Scheduled" : allOk ? "Published" : "Some posts didn't go out"}</h1>
          {state.status === "scheduled" ? (
            <p className="notice success">
              Stack will post it on {state.when} ({timeZone}).
            </p>
          ) : (
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
              {state.results.map((r) => (
                <li key={r.username}>
                  @{r.username}:{" "}
                  {r.ok ? (
                    r.permalink ? (
                      <a href={r.permalink} target="_blank" rel="noreferrer">
                        view on Instagram
                      </a>
                    ) : (
                      "published"
                    )
                  ) : (
                    <span style={{ color: "var(--bad)" }}>{r.error}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {state.adjusted === "crop" && (
            <p className="hint">The photo was cropped to fit Instagram&apos;s shape rules.</p>
          )}
          {state.adjusted === "fit" && (
            <p className="hint">The whole photo was kept, with blurred edges to fit Instagram.</p>
          )}
          <div className="row-start">
            <a href="/compose" className="button">
              <Plus aria-hidden="true" />
              Write another post
            </a>
            <Link href="/home" className="button secondary">
              Back to Home
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <form action={action} className="page compose-page">
      <div className="page-head">
        <h1>New post</h1>
        <Link href="/home" className="button ghost desktop-only">
          Cancel
        </Link>
      </div>

      <div className="compose-grid">
        <section className="card form">
          <fieldset className="radio-row">
            <legend>Post to</legend>
            {accounts.map((a) => (
              <label key={a.id} className="choice">
                <input
                  type="checkbox"
                  name="accounts"
                  value={a.id}
                  checked={selected.includes(a.id)}
                  onChange={(e) => setSelected((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))}
                />
                <span className="avatar" aria-hidden="true">
                  {a.username.charAt(0)}
                </span>
                <span>
                  @{a.username}
                  <span className="hint" style={{ display: "block", lineHeight: 1.2 }}>
                    Instagram
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="field">
            Photo
            <label className={`dropzone${photo ? " has-photo" : ""}`}>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Choose a photo"
                onChange={(e) => choosePhoto(e.target.files?.[0])}
              />
              {photo ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="" />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ color: "var(--text)", overflowWrap: "anywhere" }}>{photo.name}</b>
                    <span className="hint" style={{ display: "block" }}>
                      {upload.state === "uploading"
                        ? `Uploading… ${upload.progress}%`
                        : upload.state === "done"
                          ? `Uploaded · ${photo.size < 1048576 ? `${Math.max(1, Math.round(photo.size / 1024))} KB` : `${(photo.size / 1048576).toFixed(1)} MB`} · tap to change`
                          : "Tap to change"}
                    </span>
                    {upload.state === "uploading" && (
                      <span className="upload-bar" aria-hidden="true">
                        <span style={{ width: `${upload.progress}%` }} />
                      </span>
                    )}
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus aria-hidden="true" />
                  <b style={{ color: "var(--text)" }}>Choose a photo</b>
                  <span>From your computer, or your gallery or camera on a phone</span>
                  <span className="hint">JPG, PNG or WebP, up to 50 MB</span>
                </>
              )}
            </label>
            <input type="hidden" name="upload_path" value={upload.state === "done" ? upload.path : ""} />
            {upload.state === "error" && <p className="notice error">{upload.message}</p>}
            {outOfRange && (
              <fieldset className="radio-row fit-choice">
                <legend>
                  This photo is {photo!.ratio! < MIN_RATIO ? "taller" : "wider"} than Instagram allows. How should it
                  fit?
                </legend>
                <label className="choice">
                  <input
                    type="radio"
                    name="fit"
                    value="crop"
                    checked={fit === "crop"}
                    onChange={() => setFit("crop")}
                  />
                  Crop to fit
                </label>
                <label className="choice">
                  <input type="radio" name="fit" value="fit" checked={fit === "fit"} onChange={() => setFit("fit")} />
                  Keep whole photo
                </label>
              </fieldset>
            )}
          </div>

          <label className="field">
            <span className="row">
              Caption
              <span className={`counter${over ? " over" : ""}`}>{fullCaption.length} / 2,200</span>
            </span>
            <textarea
              name="caption"
              rows={6}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What do you want to say?"
            />
          </label>

          <div className="field">
            <span className="row">
              Hashtags <span className="hint">Added to the end of the caption</span>
            </span>
            {tags.length > 0 && (
              <div className="row-start" style={{ gap: 8 }}>
                {tags.map((t) => (
                  <span key={t} className="tag">
                    {t}
                    <button
                      type="button"
                      aria-label={`Remove ${t}`}
                      onClick={() => setTags((x) => x.filter((y) => y !== t))}
                    >
                      <X aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <input
              type="text"
              value={tagDraft}
              placeholder="Type a hashtag and press Enter"
              onChange={(e) => {
                const v = e.target.value;
                if (/[\s,]$/.test(v)) addTags(v);
                else setTagDraft(v);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTags(tagDraft);
                }
              }}
              onBlur={() => tagDraft && addTags(tagDraft)}
            />
            <input type="hidden" name="hashtags" value={tags.join(" ")} />
          </div>

          <fieldset className="radio-row">
            <legend>When</legend>
            <label className="choice">
              <input type="radio" name="when" value="now" checked={when === "now"} onChange={() => setWhen("now")} />
              Post now
              <Zap aria-hidden="true" />
            </label>
            <label className="choice">
              <input
                type="radio"
                name="when"
                value="later"
                checked={when === "later"}
                onChange={() => setWhen("later")}
              />
              Schedule
              <Clock aria-hidden="true" />
            </label>
          </fieldset>
          {when === "later" && <SchedulePicker nowLocal={minLocal} timeZone={timeZone} favorites={favorites} />}

          {state.status === "error" && <p className="notice error">{state.message}</p>}
        </section>

        <section className={`card preview-card${showPreview ? " open" : ""}`} aria-label="Preview">
          <div className="card-head">
            <h2>Preview</h2>
            <span className="pill">Instagram</span>
          </div>
          <div className="ig">
            <div className="ig-head">
              <span className="avatar" aria-hidden="true">
                {previewAccount?.username.charAt(0)}
              </span>
              {previewAccount?.username}
            </div>
            {photo ? (
              <div className="ig-frame" style={{ aspectRatio: String(previewRatio) }}>
                {outOfRange && fit === "fit" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="ig-blur" src={photo.url} alt="" aria-hidden="true" />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="ig-img"
                  src={photo.url}
                  alt="Your photo"
                  style={{ objectFit: outOfRange && fit === "fit" ? "contain" : "cover" }}
                />
              </div>
            ) : (
              <div className="ig-empty">Your photo appears here</div>
            )}
            <p className="ig-caption">
              {fullCaption ? (
                <>
                  <b>{previewAccount?.username}</b> {fullCaption}
                </>
              ) : (
                <span className="muted">Your caption appears here.</span>
              )}
            </p>
          </div>
        </section>
      </div>

      <div className="action-bar sticky">
        <button type="button" className="secondary mobile-preview-toggle" onClick={() => setShowPreview((v) => !v)}>
          {showPreview ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          {showPreview ? "Hide preview" : "Preview"}
        </button>
        <button
          type="submit"
          className="grow"
          disabled={pending || uploading || upload.state !== "done" || over || selected.length === 0}
        >
          {pending
            ? when === "now"
              ? "Publishing… (up to a minute)"
              : "Scheduling…"
            : when === "now"
              ? "Post now"
              : "Schedule post"}
          {when === "now" ? <Send aria-hidden="true" /> : <Clock aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
