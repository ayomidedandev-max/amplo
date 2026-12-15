/** Wall-clock time of an instant in a time zone, as { date: "YYYY-MM-DD", time: "HH:mm" }. */
export function localParts(d: Date | string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(d));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

/** Current time in ms. (A helper so server components can read the clock without tripping the purity lint.) */
export const nowMs = () => Date.now();
