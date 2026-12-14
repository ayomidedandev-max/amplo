"use client";

import Link from "next/link";
import { Clock, Eye, EyeOff, ImagePlus, Plus, Send, X, Zap } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { savePost, type ComposeState } from "./actions";

type Account = { id: string; username: string };
const MAX_BYTES = 4 * 1024 * 1024;

export function ComposeForm({ accounts, timeZone, minLocal }: { accounts: Account[]; timeZone: string; minLocal: string }) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(savePost, { status: "idle" });
  const [selected, setSelected] = useState<string[]>(accounts.slice(0, 1).map((a) => a.id));
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [photo, setPhoto] = useState<{ url: string; name: string; size: number } | null>(null);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [showPreview, setShowPreview] = useState(false);

  const fullCaption = useMemo(
    () => [caption.trim(), tags.join(" ")].filter(Boolean).join("\n\n"),
    [caption, tags],
  );
  const tooBig = !!photo && photo.size > MAX_BYTES;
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
            <p className="notice success">Stack will post it on {state.when} ({timeZone}).</p>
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
          {state.cropped && <p className="hint">The photo was cropped slightly to fit Instagram&apos;s shape rules.</p>}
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
                  onChange={(e) =>
                    setSelected((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))
                  }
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
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                aria-label="Choose a photo"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setPhoto(f ? { url: URL.createObjectURL(f), name: f.name, size: f.size } : null);
                }}
              />
              {photo ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="" />
                  <span>
                    <b style={{ color: "var(--text)" }}>{photo.name}</b>
                    <span className="hint" style={{ display: "block" }}>
                      Tap to change
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus aria-hidden="true" />
                  <b style={{ color: "var(--text)" }}>Choose a photo</b>
                  <span>From your computer, or your gallery or camera on a phone</span>
                  <span className="hint">JPG, PNG or WebP, up to 4 MB</span>
                </>
              )}
            </label>
            {tooBig && <p className="notice error">That photo is over 4 MB. Choose a smaller one.</p>}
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
                    <button type="button" aria-label={`Remove ${t}`} onClick={() => setTags((x) => x.filter((y) => y !== t))}>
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
              <Zap aria-hidden="true" />
              Post now
            </label>
            <label className="choice">
              <input type="radio" name="when" value="later" checked={when === "later"} onChange={() => setWhen("later")} />
              <Clock aria-hidden="true" />
              Schedule
            </label>
          </fieldset>
          {when === "later" && (
            <label className="field">
              Date and time <span className="hint">Your workspace&apos;s time zone: {timeZone}</span>
              <input name="scheduled_at" type="datetime-local" min={minLocal} required />
            </label>
          )}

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
              // eslint-disable-next-line @next/next/no-img-element
              <img className="ig-photo" src={photo.url} alt="Your photo" />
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
        <button type="submit" className="grow" disabled={pending || tooBig || over || selected.length === 0}>
        {when === "now" ? <Send aria-hidden="true" /> : <Clock aria-hidden="true" />}
          {pending ? (when === "now" ? "Publishing… (up to a minute)" : "Scheduling…") : when === "now" ? "Post now" : "Schedule post"}
        </button>
      </div>
    </form>
  );
}
