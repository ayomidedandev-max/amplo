// Reading and checking an event's details from a form (New event, Edit event, Campaign Studio+).
import { zonedTimeToUtc } from "./time";

const MAX_DAYS_AHEAD = 74;

export function readDetails(formData: FormData, timeZone: string) {
  const name = String(formData.get("name") || "").trim();
  const date = String(formData.get("date") || "");
  const time = String(formData.get("time") || "");
  const venue = String(formData.get("venue") || "").trim() || null;
  const description = String(formData.get("description") || "").trim() || null;
  // Campaign Studio+ details: only changed when the form actually sends them.
  const extra = (k: string, max: number) =>
    formData.has(k)
      ? String(formData.get(k) || "")
          .trim()
          .slice(0, max) || null
      : undefined;
  const hype = {
    audience: extra("audience", 200),
    goal: extra("goal", 60),
    vibe: extra("vibe", 120),
    assets: extra("assets", 500),
  };
  if (!name) return { error: "Give the event a name." };
  if (name.length > 120) return { error: "Keep the event name under 120 characters." };
  if (venue && venue.length > 160) return { error: "Keep the venue under 160 characters." };
  if (description && description.length > 500) return { error: "Keep the description under 500 characters." };
  const startsAt = zonedTimeToUtc(`${date}T${time}`, timeZone);
  if (!startsAt) return { error: "Pick the event's date and start time." };
  if (startsAt.getTime() < Date.now() + 60 * 60 * 1000) return { error: "The event needs to be in the future." };
  if (startsAt.getTime() > Date.now() + MAX_DAYS_AHEAD * 86400000)
    return { error: `Events can be up to ${MAX_DAYS_AHEAD} days away for now (Instagram scheduling limit).` };
  return { name, venue, description, startsAt, ...hype };
}
