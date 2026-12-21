"use client";

import { X } from "lucide-react";
import { useState } from "react";

const clean = (raw: string) =>
  raw
    .split(/[\s,]+/)
    .map((u) => u.replace(/^@+/, "").trim().toLowerCase())
    .filter((u) => /^[a-z0-9._]{1,30}$/.test(u));

/** Type Instagram usernames; each becomes a removable chip. */
export function UsernameChips({
  label,
  hint,
  name,
  max,
  value,
  onChange,
  suggestions = [],
}: {
  label: string;
  hint: string;
  name: string;
  max: number;
  value: string[];
  onChange: (next: string[]) => void;
  /** Usernames this workspace has tagged or collaborated with before, most used first. */
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const typed = draft.replace(/^@+/, "").toLowerCase();
  const matches = suggestions
    .filter((u) => !value.includes(u) && (typed ? u.includes(typed) && u !== typed : true))
    .slice(0, 5);
  const add = (raw: string) => {
    const next = [...value];
    for (const u of clean(raw)) if (!next.includes(u) && next.length < max) next.push(u);
    onChange(next);
    setDraft("");
  };
  const id = `chips-${name}`;
  return (
    <div className="field">
      <label htmlFor={id} className="row">
        {label}
        <span className="hint">
          {value.length} of {max}
        </span>
      </label>
      <span className="hint">{hint}</span>
      {value.length > 0 && (
        <div className="row-start" style={{ gap: 8 }}>
          {value.map((u) => (
            <span key={u} className="tag">
              @{u}
              <button type="button" aria-label={`Remove @${u}`} onClick={() => onChange(value.filter((x) => x !== u))}>
                <X aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      {value.length < max && (
        <div className="chips-input">
          <input
            id={id}
            type="text"
            value={draft}
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="@username, then Enter"
            onChange={(e) => {
              const v = e.target.value;
              if (/[\s,]$/.test(v)) add(v);
              else setDraft(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(draft);
              }
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              // Give a tap on a suggestion time to land first.
              window.setTimeout(() => setFocused(false), 150);
              if (draft) add(draft);
            }}
            role="combobox"
            aria-expanded={focused && matches.length > 0}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
          />
          {focused && matches.length > 0 && (
            <ul className="chips-suggest" id={`${id}-list`} role="listbox">
              <li className="chips-suggest-label" aria-hidden="true">
                {typed ? "Used before" : "Recently used"}
              </li>
              {matches.map((u) => (
                <li key={u} role="option" aria-selected="false">
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(u)}>
                    @{u}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <input type="hidden" name={name} value={value.join(" ")} />
    </div>
  );
}
