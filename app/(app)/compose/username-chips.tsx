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
}: {
  label: string;
  hint: string;
  name: string;
  max: number;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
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
          onBlur={() => draft && add(draft)}
        />
      )}
      <input type="hidden" name={name} value={value.join(" ")} />
    </div>
  );
}
