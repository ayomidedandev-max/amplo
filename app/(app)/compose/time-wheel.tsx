"use client";

import { useEffect, useRef } from "react";

const ITEM = 40; // height of one row in px
const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES = Array.from({ length: 60 }, (_, i) => i); // 0..59
const PERIODS = ["AM", "PM"];

/** A scrolling column that snaps to one value, like an iPhone alarm picker. */
function Column({
  items,
  index,
  onChange,
  label,
  format,
}: {
  items: (string | number)[];
  index: number;
  onChange: (i: number) => void;
  label: string;
  format: (v: string | number) => string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | null>(null);
  const programmatic = useRef(false);

  // keep the column lined up with the value (when it changes from a chip or the keyboard)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Math.round(el.scrollTop / ITEM) !== index) {
      programmatic.current = true;
      el.scrollTo({ top: index * ITEM, behavior: "smooth" });
      window.setTimeout(() => (programmatic.current = false), 350);
    }
  }, [index]);

  const onScroll = () => {
    if (programmatic.current) return;
    if (settle.current) window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ITEM)));
      if (i !== index) onChange(i);
    }, 90);
  };

  return (
    <div
      ref={ref}
      className="wheel-col"
      role="listbox"
      aria-label={label}
      aria-activedescendant={`${label}-${index}`}
      tabIndex={0}
      onScroll={onScroll}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const next = Math.max(0, Math.min(items.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)));
          onChange(next);
        }
      }}
    >
      {items.map((v, i) => (
        <div
          key={String(v)}
          id={`${label}-${i}`}
          role="option"
          aria-selected={i === index}
          className={`wheel-item${i === index ? " on" : ""}`}
          onClick={() => onChange(i)}
        >
          {format(v)}
        </div>
      ))}
    </div>
  );
}

/** Pick any exact time: hour, minute and AM/PM. value/onChange use 24-hour "HH:MM". */
export function TimeWheel({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  const [h24, m] = value.split(":").map(Number);
  const pm = h24 >= 12;
  const h12 = ((h24 + 11) % 12) + 1;
  const set = (hour12: number, minute: number, isPm: boolean) => {
    const h = (hour12 % 12) + (isPm ? 12 : 0);
    onChange(`${pad(h)}:${pad(minute)}`);
  };
  return (
    <div className="wheel" aria-label="Pick a time">
      <div className="wheel-band" aria-hidden="true" />
      <Column
        label="Hour"
        items={HOURS}
        index={h12 - 1}
        format={(v) => String(v)}
        onChange={(i) => set(HOURS[i], m, pm)}
      />
      <span className="wheel-colon" aria-hidden="true">
        :
      </span>
      <Column
        label="Minute"
        items={MINUTES}
        index={m}
        format={(v) => pad(Number(v))}
        onChange={(i) => set(h12, i, pm)}
      />
      <Column
        label="AM or PM"
        items={PERIODS}
        index={pm ? 1 : 0}
        format={(v) => String(v)}
        onChange={(i) => set(h12, m, i === 1)}
      />
    </div>
  );
}
