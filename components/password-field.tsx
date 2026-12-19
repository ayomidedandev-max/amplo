"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

/** Rough strength guide: length matters most, a mix of character types helps. */
function strength(p: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!p) return { score: 0, label: "" };
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  if (p.length < 8) return { score: 1, label: "Too short: use at least 8 characters" };
  if (s <= 2) return { score: 1, label: "Weak: make it longer or add numbers and symbols" };
  if (s <= 3) return { score: 2, label: "Okay" };
  return { score: 3, label: "Strong" };
}

export function PasswordField({
  label = "Password",
  name = "password",
  newPassword = false,
  hint,
  extra,
}: {
  label?: string;
  name?: string;
  /** Creating a password (shows the strength guide) rather than typing an existing one. */
  newPassword?: boolean;
  hint?: string;
  extra?: React.ReactNode;
}) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  const s = strength(value);
  return (
    <div className="field">
      <span className="field-label-row">
        <label htmlFor={`pw-${name}`}>{label}</label>
        {extra}
      </span>
      {hint && <span className="hint">{hint}</span>}
      <span className="password-wrap">
        <input
          id={`pw-${name}`}
          name={name}
          type={show ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          required
          minLength={newPassword ? 8 : undefined}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          onClick={() => setShow((v) => !v)}
        >
          {show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </span>
      {newPassword && value && (
        <span className={`pw-meter s${s.score}`} aria-live="polite">
          <span className="pw-bars" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {s.label}
        </span>
      )}
    </div>
  );
}
