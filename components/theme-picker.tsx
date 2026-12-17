"use client";

import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "auto" | "light" | "dark";

const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: "auto", label: "Automatic", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

/** Sets the theme on the page right away and remembers it in a cookie (read by the server on the next load). */
function applyTheme(next: Theme) {
  const root = window.document.documentElement;
  if (next === "auto") {
    root.removeAttribute("data-theme");
    window.document.cookie = "theme=; path=/; max-age=0; samesite=lax";
  } else {
    root.setAttribute("data-theme", next);
    window.document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
  }
}

/** Light / Dark / Automatic. Saved in a cookie so the page loads in the right theme next time. */
export function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div className="segmented" role="radiogroup" aria-label="Theme">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          className={theme === value ? "on" : undefined}
          onClick={() => choose(value)}
        >
          <Icon aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
