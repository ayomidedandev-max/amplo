"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Clock, Zap } from "lucide-react";

// All dates here are "wall-clock" times in the workspace's time zone, handled as UTC
// Date objects so the visitor's own device time zone never interferes.

type Wall = { date: string; time: string }; // "2026-12-15", "18:00"

const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (d: string, n: number) => fmtDate(new Date(toDate(d).getTime() + n * 86400000));
const dayName = (d: string, style: "short" | "long" = "short") =>
  toDate(d).toLocaleDateString("en-GB", { weekday: style, timeZone: "UTC" });
const dayLabel = (d: string) =>
  toDate(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const timeLabel = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
};
const TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
const COMMON = ["09:00", "12:00", "15:00", "18:00", "20:00"];

export type Favorites = { times: string[]; weekdaySlot: { weekday: number; time: string } | null };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function SchedulePicker({
  nowLocal,
  timeZone,
  favorites,
  initialLocal,
}: {
  initialLocal?: string;
  nowLocal: string;
  timeZone: string;
  favorites: Favorites;
}) {
  const today = nowLocal.slice(0, 10);
  const nowTime = nowLocal.slice(11, 16);
  const city = timeZone.split("/").pop()?.replace(/_/g, " ") ?? timeZone;

  const learned = favorites.times.length > 0 || !!favorites.weekdaySlot;
  const short = (t: string) => timeLabel(t).replace(":00", "");

  const quick = (() => {
    const picks: (Wall & { label: string })[] = [];
    const add = (label: string, date: string, time: string) => {
      if (!picks.some((p) => p.date === date && p.time === time)) picks.push({ label, date, time });
    };
    const tomorrow = addDays(today, 1);
    // Times this person picks most often come first…
    for (const t of favorites.times) {
      if (t > nowTime) add(`Today, ${short(t)}`, today, t);
      add(`Tomorrow, ${short(t)}`, tomorrow, t);
    }
    if (favorites.weekdaySlot) {
      const { weekday, time } = favorites.weekdaySlot;
      const ahead = (weekday - toDate(today).getUTCDay() + 7) % 7 || 7;
      add(`${WEEKDAYS[weekday]}, ${short(time)}`, addDays(today, ahead), time);
    }
    // …then sensible defaults fill the rest.
    if (nowTime < "17:30") add("Tonight, 6 PM", today, "18:00");
    add("Tomorrow, 9 AM", tomorrow, "09:00");
    add("Tomorrow, 12 PM", tomorrow, "12:00");
    add("Tomorrow, 6 PM", tomorrow, "18:00");
    const toSat = (6 - toDate(today).getUTCDay() + 7) % 7 || 7;
    if (toSat > 1) add(`Saturday, 10 AM`, addDays(today, toSat), "10:00");
    return picks.slice(0, 5);
  })();

  const commonTimes = Array.from(new Set([...favorites.times, ...COMMON]))
    .slice(0, 6)
    .sort();

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i)), [today]);
  const [value, setValue] = useState<Wall>(
    initialLocal
      ? { date: initialLocal.slice(0, 10), time: initialLocal.slice(11, 16) }
      : { date: quick[0].date, time: quick[0].time },
  );
  const inPast = value.date < today || (value.date === today && value.time <= nowTime);

  const dayText = (d: string) => (d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : dayName(d, "long"));

  return (
    <div className="picker">
      <input type="hidden" name="scheduled_at" value={`${value.date}T${value.time}`} />

      <div className="stack-sm">
        <span className="picker-label">
          <Zap aria-hidden="true" /> Quick picks
          {learned && <span className="hint">Based on when you usually post</span>}
        </span>
        <div className="picker-group quick" role="group" aria-label="Quick picks">
          {quick.map((q) => {
            const on = q.date === value.date && q.time === value.time;
            return (
              <button
                key={q.label}
                type="button"
                className={`chip${on ? " on" : ""}`}
                aria-pressed={on}
                onClick={() => setValue({ date: q.date, time: q.time })}
              >
                {q.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="stack-sm">
        <span className="picker-label">
          <CalendarDays aria-hidden="true" /> Day
        </span>
        <div className="day-strip" role="group" aria-label="Day">
          {days.map((d) => {
            const on = d === value.date;
            return (
              <button
                key={d}
                type="button"
                className={`day${on ? " on" : ""}`}
                aria-pressed={on}
                onClick={() => setValue((v) => ({ ...v, date: d }))}
              >
                <span className="day-name">{d === today ? "Today" : dayName(d)}</span>
                <span className="day-num">{toDate(d).getUTCDate()}</span>
                <span className="day-month">
                  {toDate(d).toLocaleDateString("en-GB", {
                    month: "short",
                    timeZone: "UTC",
                  })}
                </span>
              </button>
            );
          })}
        </div>
        <label className="small muted later-date">
          Later than that?{" "}
          <input
            type="date"
            min={today}
            value={days.includes(value.date) ? "" : value.date}
            onChange={(e) => e.target.value && setValue((v) => ({ ...v, date: e.target.value }))}
          />
        </label>
      </div>

      <div className="stack-sm">
        <span className="picker-label">
          <Clock aria-hidden="true" /> Time
        </span>
        <div className="picker-group" role="group" aria-label="Time">
          {commonTimes.map((t) => {
            const on = t === value.time;
            return (
              <button
                key={t}
                type="button"
                className={`chip${on ? " on" : ""}`}
                aria-pressed={on}
                onClick={() => setValue((v) => ({ ...v, time: t }))}
              >
                {timeLabel(t)}
              </button>
            );
          })}
          <select
            aria-label="Other time"
            className={`chip-select${commonTimes.includes(value.time) ? "" : " on"}`}
            value={commonTimes.includes(value.time) ? "" : value.time}
            onChange={(e) => e.target.value && setValue((v) => ({ ...v, time: e.target.value }))}
          >
            <option value="">Other time…</option>
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {timeLabel(t)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className={`picker-summary${inPast ? " bad" : ""}`} aria-live="polite">
        {inPast ? (
          <>That time has already passed. Pick a later one.</>
        ) : (
          <>
            Posts <b>{dayText(value.date)}</b>, {dayLabel(value.date)} at <b>{timeLabel(value.time)}</b>{" "}
            <span className="muted">({city} time)</span>
          </>
        )}
      </p>
    </div>
  );
}
