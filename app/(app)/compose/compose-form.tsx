"use client";

import { useActionState, useState } from "react";
import { savePost, type ComposeState } from "./actions";

type Account = { id: string; username: string };

export function ComposeForm({ accounts, timeZone, minLocal }: { accounts: Account[]; timeZone: string; minLocal: string }) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(savePost, { status: "idle" });
  const [when, setWhen] = useState<"now" | "later">("now");
  const [caption, setCaption] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [tooBig, setTooBig] = useState(false);

  if (state.status === "scheduled") {
    return (
      <div className="stack-form">
        <p className="notice success">Scheduled for {state.when}. Stack will post it automatically.</p>
        {state.cropped && <p className="hint">The photo was cropped slightly to fit Instagram&apos;s shape rules.</p>}
        <div className="row">
          <a href="/home">Back to Home</a>
          <a className="button" href="/compose">
            Write another post
          </a>
        </div>
      </div>
    );
  }

  if (state.status === "published") {
    const allOk = state.results.every((r) => r.ok);
    return (
      <div className="stack-form">
        <p className={`notice ${allOk ? "success" : "error"}`}>{allOk ? "Published!" : "Some posts didn't go out."}</p>
        <ul className="checklist">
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
                r.error
              )}
            </li>
          ))}
        </ul>
        {state.cropped && <p className="hint">The photo was cropped slightly to fit Instagram&apos;s shape rules.</p>}
        <div className="row">
          <a href="/home">Back to Home</a>
          <a className="button" href="/compose">
            Write another post
          </a>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="compose">
      <div className="stack-form">
        <fieldset className="accounts">
          <legend>Post to</legend>
          {accounts.map((a, i) => (
            <label key={a.id} className="account-chip">
              <input type="checkbox" name="accounts" value={a.id} defaultChecked={i === 0} />@{a.username}
              <span className="muted"> · Instagram</span>
            </label>
          ))}
        </fieldset>

        <label>
          Photo <span className="hint">JPG, PNG or WebP, up to 4 MB. On a phone this opens your gallery or camera.</span>
          <input
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
            onChange={(e) => {
              const f = e.target.files?.[0];
              setTooBig(!!f && f.size > 4 * 1024 * 1024);
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
          />
        </label>
        {tooBig && <p className="notice error">That photo is over 4 MB. Choose a smaller one.</p>}

        <label>
          <span className="row">
            Caption <span className="hint">{caption.length} / 2,200</span>
          </span>
          <textarea name="caption" rows={6} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
        </label>

        <label>
          Hashtags <span className="hint">Separated by spaces, added to the end of the caption</span>
          <input name="hashtags" placeholder="#LSAUNILAG #FreshersWeek" />
        </label>

        <fieldset className="when">
          <legend>When</legend>
          <label className="account-chip">
            <input type="radio" name="when" value="now" checked={when === "now"} onChange={() => setWhen("now")} />
            Post now
          </label>
          <label className="account-chip">
            <input type="radio" name="when" value="later" checked={when === "later"} onChange={() => setWhen("later")} />
            Schedule
          </label>
        </fieldset>
        {when === "later" && (
          <label>
            Date and time <span className="hint">In your workspace&apos;s time zone ({timeZone})</span>
            <input name="scheduled_at" type="datetime-local" min={minLocal} required />
          </label>
        )}

        <button type="submit" disabled={pending || tooBig}>
          {pending ? (when === "now" ? "Publishing… (up to a minute)" : "Scheduling…") : when === "now" ? "Post now" : "Schedule post"}
        </button>
        {state.status === "error" && <p className="notice error">{state.message}</p>}
      </div>

      <aside className="preview">
        <div className="ig-card">
          <div className="ig-head">@{accounts[0]?.username}</div>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Selected photo" />
          ) : (
            <div className="ig-empty">Your photo appears here</div>
          )}
          <p className="ig-caption">{caption || "Your caption appears here."}</p>
        </div>
      </aside>
    </form>
  );
}
