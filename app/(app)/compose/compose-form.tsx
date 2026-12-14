"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock, Eye, EyeOff, ImagePlus, Plus, Send, X, Zap } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { discardUpload, savePost, startUpload, type ComposeState } from "./actions";
import { SchedulePicker, type Favorites } from "./schedule-picker";

type Account = { id: string; username: string };
const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MIN_RATIO = 0.8; // Instagram's tallest allowed shape (4:5)
const MAX_RATIO = 1.91; // and widest (1.91:1)

const MAX_PHOTOS = 10;

type Photo = { id: string; url: string; name: string; size: number; ratio: number | null; upload: Upload };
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
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [pickError, setPickError] = useState<string | null>(null);
  const [fit, setFit] = useState<"crop" | "fit">("crop");
  const [slide, setSlide] = useState(0);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [showPreview, setShowPreview] = useState(false);

  const fullCaption = useMemo(() => [caption.trim(), tags.join(" ")].filter(Boolean).join("\n\n"), [caption, tags]);
  const first = photos[0];
  // The first photo sets the shape for the whole post (Instagram crops carousels to it).
  const outOfRange = !!first?.ratio && (first.ratio < MIN_RATIO || first.ratio > MAX_RATIO);
  const previewRatio = first?.ratio ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, first.ratio)) : 0.8;
  const uploading = photos.some((p) => p.upload.state === "uploading");
  const allUploaded = photos.length > 0 && photos.every((p) => p.upload.state === "done");
  const current = photos[Math.min(slide, Math.max(0, photos.length - 1))];

  const update = (id: string, patch: Partial<Photo>) =>
    setPhotos((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const uploadOne = async (photo: Photo, f: File) => {
    const ticket = await startUpload(f.type, f.size);
    if (!ticket.ok) return update(photo.id, { upload: { state: "error", message: ticket.message } });
    try {
      await putWithProgress(ticket.signedUrl, f, (progress) =>
        update(photo.id, { upload: { state: "uploading", progress } }),
      );
      update(photo.id, { upload: { state: "done", path: ticket.path } });
    } catch (err) {
      update(photo.id, { upload: { state: "error", message: err instanceof Error ? err.message : "Upload failed." } });
    }
  };

  const addPhotos = (files: FileList | null) => {
    setPickError(null);
    if (!files || files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    const chosen = Array.from(files);
    if (chosen.length > room)
      setPickError(`Instagram allows up to ${MAX_PHOTOS} photos per post, so only the first ${room} were added.`);
    const added: { photo: Photo; file: File }[] = [];
    for (const f of chosen.slice(0, Math.max(0, room))) {
      if (!ACCEPTED.includes(f.type)) {
        setPickError(`${f.name}: use a JPG, PNG or WebP photo. Videos are coming soon.`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        setPickError(`${f.name} is over 50 MB. Choose a smaller photo.`);
        continue;
      }
      const url = URL.createObjectURL(f);
      const photo: Photo = {
        id: crypto.randomUUID(),
        url,
        name: f.name,
        size: f.size,
        ratio: null,
        upload: { state: "uploading", progress: 0 },
      };
      const img = new Image();
      img.onload = () => update(photo.id, { ratio: img.naturalWidth / img.naturalHeight });
      img.src = url;
      added.push({ photo, file: f });
    }
    setPhotos((list) => [...list, ...added.map((a) => a.photo)]);
    for (const a of added) void uploadOne(a.photo, a.file);
  };

  const removePhoto = (photo: Photo) => {
    setPhotos((list) => list.filter((p) => p.id !== photo.id));
    setSlide(0);
    URL.revokeObjectURL(photo.url);
    if (photo.upload.state === "done") void discardUpload(photo.upload.path);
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
            <span className="row">
              Photos
              <span className="hint">
                {photos.length > 0
                  ? `${photos.length} of ${MAX_PHOTOS}`
                  : `Up to ${MAX_PHOTOS} · a carousel if more than one`}
              </span>
            </span>
            {photos.length === 0 ? (
              <label className="dropzone">
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Choose photos"
                  onChange={(e) => {
                    addPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <ImagePlus aria-hidden="true" />
                <b style={{ color: "var(--text)" }}>Choose photos</b>
                <span>From your computer, or your gallery or camera on a phone</span>
                <span className="hint">JPG, PNG or WebP, up to 50 MB each</span>
              </label>
            ) : (
              <div className="photo-grid">
                {photos.map((p, i) => (
                  <div key={p.id} className={`photo-tile${p.upload.state === "error" ? " failed" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Photo ${i + 1}: ${p.name}`} onClick={() => setSlide(i)} />
                    {i === 0 && photos.length > 1 && <span className="tile-badge">Cover</span>}
                    <button
                      type="button"
                      className="tile-remove"
                      aria-label={`Remove ${p.name}`}
                      onClick={() => removePhoto(p)}
                    >
                      <X aria-hidden="true" />
                    </button>
                    {p.upload.state === "uploading" && (
                      <span className="tile-progress" aria-label={`Uploading ${p.upload.progress}%`}>
                        <span style={{ width: `${p.upload.progress}%` }} />
                      </span>
                    )}
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <label className="photo-tile add">
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Add more photos"
                      onChange={(e) => {
                        addPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <Plus aria-hidden="true" />
                    <span>Add</span>
                  </label>
                )}
              </div>
            )}
            {photos.map((p) =>
              p.upload.state === "done" ? (
                <input key={p.id} type="hidden" name="upload_path" value={p.upload.path} />
              ) : null,
            )}
            {photos.some((p) => p.upload.state === "error") && (
              <p className="notice error">Some photos didn&apos;t upload. Remove them with the ✕ and try again.</p>
            )}
            {pickError && <p className="notice error">{pickError}</p>}
            {photos.length > 1 && (
              <p className="hint">
                The first photo is the cover, and the others take its shape (Instagram&apos;s rule).
              </p>
            )}
            {outOfRange && (
              <fieldset className="radio-row fit-choice">
                <legend>
                  {photos.length > 1 ? "The first photo" : "This photo"} is{" "}
                  {first!.ratio! < MIN_RATIO ? "taller" : "wider"} than Instagram allows. How should it fit?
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
            {photos.length > 1 && !outOfRange && <input type="hidden" name="fit" value={fit} />}
            {photos.length > 1 && !outOfRange && (
              <fieldset className="radio-row fit-choice">
                <legend>If another photo is a different shape:</legend>
                <label className="choice">
                  <input type="radio" name="fit_ui" checked={fit === "crop"} onChange={() => setFit("crop")} />
                  Crop it
                </label>
                <label className="choice">
                  <input type="radio" name="fit_ui" checked={fit === "fit"} onChange={() => setFit("fit")} />
                  Keep it whole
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
            {current ? (
              <div className="ig-frame" style={{ aspectRatio: String(previewRatio) }}>
                {(current === first ? outOfRange : Math.abs((current.ratio ?? previewRatio) - previewRatio) > 0.01) &&
                  fit === "fit" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="ig-blur" src={current.url} alt="" aria-hidden="true" />
                  )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="ig-img"
                  src={current.url}
                  alt="Your photo"
                  style={{ objectFit: fit === "fit" ? "contain" : "cover" }}
                />
                {photos.length > 1 && (
                  <>
                    <span className="ig-count">
                      {photos.indexOf(current) + 1}/{photos.length}
                    </span>
                    <button
                      type="button"
                      className="ig-nav prev"
                      aria-label="Previous photo"
                      disabled={photos.indexOf(current) === 0}
                      onClick={() => setSlide(photos.indexOf(current) - 1)}
                    >
                      <ChevronLeft aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ig-nav next"
                      aria-label="Next photo"
                      disabled={photos.indexOf(current) === photos.length - 1}
                      onClick={() => setSlide(photos.indexOf(current) + 1)}
                    >
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="ig-empty">Your photos appear here</div>
            )}
            {photos.length > 1 && (
              <div className="ig-dots" aria-hidden="true">
                {photos.map((p) => (
                  <span key={p.id} className={p === current ? "on" : ""} />
                ))}
              </div>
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
          disabled={pending || uploading || !allUploaded || over || selected.length === 0}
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
