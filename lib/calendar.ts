// Month-grid helpers. Dates are wall-clock "YYYY-MM-DD" strings in the workspace's time zone,
// handled as UTC dates so the viewer's own time zone never shifts a day.

const pad = (n: number) => String(n).padStart(2, "0");
export const toUTC = (d: string) => new Date(`${d}T00:00:00Z`);
export const fmt = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const addDays = (d: string, n: number) => fmt(new Date(toUTC(d).getTime() + n * 86400000));

/** "2026-12" → the first and last day of that month. */
export function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const first = `${y}-${pad(m)}-01`;
  const last = fmt(new Date(Date.UTC(y, m, 0)));
  return { first, last };
}

export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/** Weeks start on Monday. Returns 5 or 6 rows of 7 dates, including the edges of nearby months. */
export function monthGrid(month: string): string[][] {
  const { first, last } = monthBounds(month);
  const lead = (toUTC(first).getUTCDay() + 6) % 7; // days before the 1st, back to Monday
  let day = addDays(first, -lead);
  const weeks: string[][] = [];
  while (weeks.length < 6) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(day, i));
    weeks.push(week);
    day = addDays(day, 7);
    if (day > last) break;
  }
  return weeks;
}

export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isDay = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s).getTime());

export const monthTitle = (month: string) =>
  toUTC(`${month}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
export const dayTitle = (d: string) =>
  toUTC(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
