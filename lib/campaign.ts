// Plans an event campaign: which posts, when, and a first-draft caption for each.
import { zonedTimeToUtc } from "./time";

export type CampaignStep = "announcement" | "one_week" | "three_days" | "day_of" | "recap";

export const STEP_LABEL: Record<CampaignStep, string> = {
  announcement: "Announcement",
  one_week: "One week to go",
  three_days: "Three days to go",
  day_of: "Day of the event",
  recap: "Recap",
};

export type EventInfo = { name: string; startsAt: Date; venue: string | null; description: string | null };
export type PlannedPost = { step: CampaignStep; at: Date; caption: string; needsPhotos: boolean };

const pad = (n: number) => String(n).padStart(2, "0");

/** Wall-clock parts of an instant in a time zone. */
function wall(d: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const at = (date: string, time: string, timeZone: string) => zonedTimeToUtc(`${date}T${time}`, timeZone)!;

export function describeWhen(d: Date, timeZone: string) {
  const day = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone });
  const weekday = d.toLocaleDateString("en-GB", { weekday: "long", timeZone });
  return { day, time, weekday };
}

export function captionFor(step: CampaignStep, e: EventInfo, timeZone: string): string {
  const { day, time, weekday } = describeWhen(e.startsAt, timeZone);
  const where = e.venue ? ` at ${e.venue}` : "";
  const about = e.description ? `\n\n${e.description}` : "";
  switch (step) {
    case "announcement":
      return `Save the date! ${e.name} is happening on ${day}, ${time}${where}.${about}\n\nYou don't want to miss this one.`;
    case "one_week":
      return `One week to go until ${e.name}!\n\n${day} · ${time}${e.venue ? ` · ${e.venue}` : ""}\n\nTell a friend and get ready.`;
    case "three_days":
      return `3 days left! ${e.name} is this ${weekday}, ${time}${where}.\n\nWho's coming? Let us know in the comments.`;
    case "day_of":
      return `Today's the day! ${e.name} starts at ${time}${where}. See you there!`;
    case "recap":
      return `Thank you to everyone who came to ${e.name}! Here are some of our favourite moments.`;
  }
}

/**
 * Default plan (all times in the workspace's zone):
 * announcement 2 weeks before at 6 PM (or the next 6 PM if that's passed), one week before at 6 PM,
 * three days before at 12 PM, on the day 4 hours before the start (not before 8 AM), recap the next day at 6 PM.
 * Steps whose time has already passed, or that would crowd the next step, are skipped.
 */
export function planCampaign(e: EventInfo, timeZone: string, now = new Date()): PlannedPost[] {
  const start = wall(e.startsAt, timeZone);
  const soon = now.getTime() + 15 * 60 * 1000;
  const dayOfDefault = new Date(e.startsAt.getTime() - 4 * 3600 * 1000);
  const eightAm = at(start.date, "08:00", timeZone);
  const dayOf =
    dayOfDefault < eightAm ? new Date(Math.min(eightAm.getTime(), e.startsAt.getTime() - 3600 * 1000)) : dayOfDefault;

  const all: { step: CampaignStep; at: Date }[] = [
    { step: "one_week", at: at(addDays(start.date, -7), "18:00", timeZone) },
    { step: "three_days", at: at(addDays(start.date, -3), "12:00", timeZone) },
    { step: "day_of", at: dayOf },
    { step: "recap", at: at(addDays(start.date, 1), "18:00", timeZone) },
  ];
  const fixed = all.filter((s) => s.at.getTime() > soon);

  // Announcement: two weeks out, or the next 6 PM, as long as it lands >12h before the next post.
  let announce = at(addDays(start.date, -14), "18:00", timeZone);
  if (announce.getTime() <= soon) {
    const today = wall(now, timeZone).date;
    announce = at(today, "18:00", timeZone);
    if (announce.getTime() <= soon) announce = at(addDays(today, 1), "18:00", timeZone);
  }
  const nextFixed = fixed.find((s) => s.step !== "recap");
  const plan = [...fixed];
  if (announce < e.startsAt && (!nextFixed || nextFixed.at.getTime() - announce.getTime() > 12 * 3600 * 1000)) {
    plan.unshift({ step: "announcement", at: announce });
  }
  return plan.map((s) => ({ ...s, caption: captionFor(s.step, e, timeZone), needsPhotos: s.step === "recap" }));
}
