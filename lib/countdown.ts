import { nowMs } from "@/lib/local-time";

/** "Today", "Tomorrow", "In 6 days" for an upcoming event; null once it has passed. */
export function countdownLabel(startsAt: string): string | null {
  const ms = new Date(startsAt).getTime() - nowMs();
  if (ms < -6 * 3600000) return null; // give it the day itself
  const days = Math.ceil(ms / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}
