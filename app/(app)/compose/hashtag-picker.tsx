"use client";

import { Bookmark, Plus, X } from "lucide-react";
import { useState } from "react";
import { saveHashtagSet } from "./actions";

export type HashtagSet = { id: string; name: string; tags: string[] };

const clean = (raw: string) =>
  raw
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#*/, "").replace(/[^\p{L}\p{N}_]/gu, ""))
    .filter(Boolean)
    .map((t) => `#${t}`);

/** Hashtag chips + saved sets (one tap adds a whole set) + this workspace's most-used hashtags. */
export function HashtagPicker({
  tags,
  setTags,
  initialSets,
  frequent,
}: {
  tags: string[];
  setTags: (next: string[] | ((prev: string[]) => string[])) => void;
  initialSets: HashtagSet[];
  frequent: string[];
}) {
  const [draft, setDraft] = useState("");
  const [sets, setSets] = useState(initialSets);
  const [naming, setNaming] = useState(false);
  const [setName, setSetName] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase());
  const add = (list: string[]) =>
    setTags((prev) => {
      const next = [...prev];
      for (const t of list) if (!next.some((x) => x.toLowerCase() === t.toLowerCase())) next.push(t);
      return next.slice(0, 30);
    });
  const commitDraft = () => {
    if (draft.trim()) add(clean(draft));
    setDraft("");
  };
  const suggestions = frequent.filter((t) => !has(t));

  return (
    <div className="field">
      <span className="row">
        Hashtags{" "}
        <span className="hint">{tags.length > 0 ? `${tags.length} of 30` : "Added to the end of the caption"}</span>
      </span>

      {sets.length > 0 && (
        <div className="row-start" style={{ gap: 8 }} role="group" aria-label="Saved hashtag sets">
          {sets.map((s) => (
            <button
              key={s.id}
              type="button"
              className="chip"
              title={s.tags.join(" ")}
              onClick={() => add(s.tags)}
              aria-label={`Add saved set ${s.name}: ${s.tags.join(" ")}`}
            >
              {s.name} <span className="muted">({s.tags.length})</span>
              <Plus aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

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
        value={draft}
        placeholder="Type a hashtag and press Enter"
        onChange={(e) => {
          const v = e.target.value;
          if (/[\s,]$/.test(v)) {
            add(clean(v));
            setDraft("");
          } else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDraft();
          }
        }}
        onBlur={commitDraft}
      />

      {suggestions.length > 0 && (
        <div className="row-start" style={{ gap: 6 }} role="group" aria-label="Your frequent hashtags">
          <span className="hint">You often use:</span>
          {suggestions.map((t) => (
            <button key={t} type="button" className="suggest" onClick={() => add([t])}>
              {t}
            </button>
          ))}
        </div>
      )}

      {tags.length > 0 &&
        (naming ? (
          <div className="row-start" style={{ gap: 8 }}>
            <input
              type="text"
              value={setName}
              maxLength={40}
              placeholder="Name this set, e.g. LSA default"
              aria-label="Name for this hashtag set"
              style={{ flex: "1 1 200px", width: "auto" }}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              onChange={(e) => setSetName(e.target.value)}
            />
            <button
              type="button"
              className="secondary small"
              onClick={async () => {
                const res = await saveHashtagSet(setName, tags);
                if (res.ok) {
                  setSets((s) => [...s, res.set]);
                  setNaming(false);
                  setSetName("");
                  setMessage({ ok: true, text: `Saved “${res.set.name}”. Tap it any time to add these hashtags.` });
                } else setMessage({ ok: false, text: res.message });
              }}
            >
              Save set
            </button>
            <button type="button" className="ghost small" onClick={() => setNaming(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="link-button"
            style={{ justifySelf: "start" }}
            onClick={() => setNaming(true)}
          >
            <Bookmark aria-hidden="true" style={{ width: 16, height: 16 }} /> Save these as a set
          </button>
        ))}
      {message && <p className={`small ${message.ok ? "" : "danger-text"}`}>{message.text}</p>}

      <input type="hidden" name="hashtags" value={tags.join(" ")} />
    </div>
  );
}
