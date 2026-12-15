"use client";

import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { Clock, Eye, EyeOff, ImagePlus, Plus, Send, Zap } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { discardUpload, savePost, startUpload, type ComposeState } from "./actions";
import { CarouselPreview } from "./carousel-preview";
import { putWithProgress } from "@/lib/client/upload";
import { HashtagPicker, type HashtagSet } from "./hashtag-picker";
import { PhotoGrid } from "./photo-grid";
import { SchedulePicker, type Favorites } from "./schedule-picker";

type Account = { id: string; username: string; platform: string };
const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MIN_RATIO = 0.8; // Instagram's tallest allowed shape (4:5)
const MAX_RATIO = 1.91; // and widest (1.91:1)

const MAX_PHOTOS = 10;

type Photo = { id: string; url: string; name: string; size: number; ratio: number | null; upload: Upload };

/** What an existing scheduled post looks like when opened for editing. */
export type ComposeInitial = {
  postId: string;
  caption: string;
  accountIds: string[];
  scheduledLocal: string; // "YYYY-MM-DDTHH:mm" in the workspace zone
  photos: { id: string; url: string; ratio: number }[];
  eventId?: string | null;
  isDraft?: boolean;
};
type Upload =
  | { state: "idle" }
  | { state: "uploading"; progress: number }
  | { state: "done"; path: string }
  | { state: "error"; message: string };

/** Sends the file straight to storage with a progress callback. */
export function ComposeForm({
  accounts,
  timeZone,
  minLocal,
  favorites,
  initial,
  hashtagSets = [],
  frequentTags = [],
}: {
  hashtagSets?: HashtagSet[];
  frequentTags?: string[];
  initial?: ComposeInitial;
  accounts: Account[];
  timeZone: string;
  minLocal: string;
  favorites: Favorites;
}) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(savePost, { status: "idle" });
  const [selected, setSelected] = useState<string[]>(initial?.accountIds ?? accounts.slice(0, 1).map((a) => a.id));
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [tags, setTags] = useState<string[]>([]);
  const [photos, setPhotos] = useState<Photo[]>(
    () =>
      initial?.photos.map((p, i) => ({
        id: p.id,
        url: p.url,
        name: `Photo ${i + 1}`,
        size: 0,
        ratio: p.ratio,
        upload: { state: "done", path: `existing:${p.id}` },
      })) ?? [],
  );
  const [pickError, setPickError] = useState<string | null>(null);
  const [fit, setFit] = useState<"crop" | "fit">("crop");
  const [slide, setSlide] = useState(0);
  const [when, setWhen] = useState<"now" | "later">(initial ? "later" : "now");
  const [showPreview, setShowPreview] = useState(false);

  const fullCaption = useMemo(() => [caption.trim(), tags.join(" ")].filter(Boolean).join("\n\n"), [caption, tags]);
  const first = photos[0];
  // The first photo sets the shape for the whole post (Instagram crops carousels to it).
  const outOfRange = !!first?.ratio && (first.ratio < MIN_RATIO || first.ratio > MAX_RATIO);
  const previewRatio = first?.ratio ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, first.ratio)) : 0.8;
  const uploading = photos.some((p) => p.upload.state === "uploading");
  const needsPhoto = accounts.some((a) => a.platform === "instagram" && selected.includes(a.id));
  const allUploaded = (photos.length > 0 || !needsPhoto) && photos.every((p) => p.upload.state === "done");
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
    if (photo.url.startsWith("blob:")) URL.revokeObjectURL(photo.url);
    // Only brand-new uploads are thrown away; existing photos are handled when you save.
    if (photo.upload.state === "done" && !photo.upload.path.startsWith("existing:"))
      void discardUpload(photo.upload.path);
  };
  const over = fullCaption.length > 2200;
  const previewAccount = accounts.find((a) => selected.includes(a.id)) ?? accounts[0];

  if (state.status === "scheduled" || state.status === "published") {
    const allOk = state.status === "scheduled" || state.results.every((r) => r.ok);
    return (
      <div className="page">
        <section className="card stack" style={{ maxWidth: 560 }}>
          <h1>
            {state.status === "scheduled"
              ? state.edited && !initial?.isDraft
                ? "Changes saved"
                : "Scheduled"
              : allOk
                ? "Published"
                : "Some posts didn't go out"}
          </h1>
          {state.status === "scheduled" ? (
            <p className="notice success">
              {APP_NAME} will post it on {state.when} ({timeZone}).
            </p>
          ) : (
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
              {state.results.map((r) => (
                <li key={r.username}>
                  {r.username}:{" "}
                  {r.ok ? (
                    r.permalink ? (
                      <a href={r.permalink} target="_blank" rel="noreferrer">
                        view post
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
            {initial?.eventId ? (
              <Link href={`/events/${initial.eventId}`} className="button secondary">
                Back to the event
              </Link>
            ) : (
              <Link href="/home" className="button secondary">
                Back to Home
              </Link>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <form action={action} className="page compose-page">
      <div className="page-head">
        <h1>{initial ? (initial.isDraft ? "Edit draft" : "Edit scheduled post") : "New post"}</h1>
        <Link href={initial?.eventId ? `/events/${initial.eventId}` : "/home"} className="button ghost desktop-only">
          Cancel
        </Link>
      </div>

      {initial && <input type="hidden" name="edit_post_id" value={initial.postId} />}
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
                  {a.platform === "instagram" ? `@${a.username}` : a.username}
                  <span className="hint" style={{ display: "block", lineHeight: 1.2 }}>
                    {a.platform === "linkedin" ? "LinkedIn profile" : "Instagram"}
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
              <PhotoGrid
                photos={photos}
                onReorder={setPhotos}
                onRemove={removePhoto}
                onSelect={(i) => {
                  setSlide(i);
                  setShowPreview(true);
                }}
                addTile={
                  photos.length < MAX_PHOTOS ? (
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
                  ) : null
                }
              />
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

          <HashtagPicker tags={tags} setTags={setTags} initialSets={hashtagSets} frequent={frequentTags} />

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
          {when === "later" && (
            <SchedulePicker
              nowLocal={minLocal}
              timeZone={timeZone}
              favorites={favorites}
              initialLocal={initial?.scheduledLocal}
            />
          )}

          {state.status === "error" && <p className="notice error">{state.message}</p>}
        </section>

        <section className={`card preview-card${showPreview ? " open" : ""}`} aria-label="Preview">
          <div className="card-head">
            <h2>Preview</h2>
            <span className="pill">{previewAccount?.platform === "linkedin" ? "LinkedIn" : "Instagram"}</span>
          </div>
          <div className="ig">
            <div className="ig-head">
              <span className="avatar" aria-hidden="true">
                {previewAccount?.username.charAt(0)}
              </span>
              {previewAccount?.username}
            </div>
            {photos.length > 0 ? (
              <CarouselPreview photos={photos} ratio={previewRatio} fit={fit} index={slide} onIndexChange={setSlide} />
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
          {uploading
            ? "Uploading photos…"
            : pending
              ? when === "now"
                ? "Publishing… (up to a minute)"
                : initial
                  ? "Saving…"
                  : "Scheduling…"
              : when === "now"
                ? "Post now"
                : initial && !initial.isDraft
                  ? "Save changes"
                  : "Schedule post"}
          {when === "now" ? <Send aria-hidden="true" /> : <Clock aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
