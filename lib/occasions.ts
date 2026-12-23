import { addDays, fmt, toUTC } from "./calendar";

// Holidays and special days Home reminds people about. Nothing is fetched: fixed days repeat every year,
// Easter is worked out, and Islamic dates come from the calendar built into the server.

export type OccasionTone = "party" | "love" | "nation" | "calm";
type Occasion = {
  key: string;
  name: string;
  /** The day in a given year, as "YYYY-MM-DD" (null = not in that year). */
  on: (year: number) => string | null;
  title: string;
  text: string;
  tone: OccasionTone;
  /** Shown only to workspaces on Nigerian time. */
  nigeria?: boolean;
  /** Set by the moon, so the real day can move. */
  moon?: boolean;
};
export type OccasionPrompt = {
  key: string;
  date: string;
  name: string;
  title: string;
  text: string;
  tone: OccasionTone;
  moon: boolean;
  day: string;
  countdown: string;
};

/** How many days before the day the reminder starts. */
export const REMIND_DAYS = 10;

const fixed = (monthDay: string) => (y: number) => `${y}-${monthDay}`;

export function easter(y: number): string {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return fmt(new Date(Date.UTC(y, month - 1, day)));
}
const fromEaster = (days: number) => (y: number) => addDays(easter(y), days);

/** The nth Sunday of a month. */
const nthSunday = (month: number, nth: number) => (y: number) => {
  const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay();
  return fmt(new Date(Date.UTC(y, month - 1, 1 + ((7 - first) % 7) + (nth - 1) * 7)));
};

// Dates Nigerian calendars expect, where they differ from the calculated ones.
const EXPECTED: Record<string, string> = {
  "2027-10-1": "2027-03-10",
  "2027-12-10": "2027-05-17",
  "2027-3-12": "2027-08-15",
};
/** A day of the Islamic year (month, day), as a calendar date. */
const islamic = (month: number, day: number) => (y: number) => {
  const known = EXPECTED[`${y}-${month}-${day}`];
  if (known) return known;
  const f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
  });
  for (let d = `${y}-01-01`; d <= `${y}-12-31`; d = addDays(d, 1)) {
    const parts = f.formatToParts(toUTC(d));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    if (get("month") === month && get("day") === day) return d;
  }
  return null;
};

export const OCCASIONS: Occasion[] = [
  {
    key: "new-year",
    name: "New Year's Day",
    on: fixed("01-01"),
    title: "New year, first post",
    text: "Start as you mean to go on. Line up your New Year message now and enjoy the countdown.",
    tone: "party",
  },
  {
    key: "armed-forces",
    name: "Armed Forces Remembrance Day",
    on: fixed("01-15"),
    title: "A day to remember",
    text: "Nigeria honours its fallen heroes. You can prepare a few words of respect ahead of the day.",
    tone: "calm",
    nigeria: true,
  },
  {
    key: "valentine",
    name: "Valentine's Day",
    on: fixed("02-14"),
    title: "Love is in the air",
    text: "It should be on your page too. Got something sweet to share?",
    tone: "love",
  },
  {
    key: "womens-day",
    name: "International Women's Day",
    on: fixed("03-08"),
    title: "Celebrate the women around you",
    text: "Whose story deserves the spotlight this year? Give her a post.",
    tone: "love",
  },
  {
    key: "mothers-day",
    name: "Mothering Sunday",
    on: fromEaster(-21),
    title: "Mum deserves a post",
    text: "Mothering Sunday is close. Say it nicely, and say it on time.",
    tone: "love",
    nigeria: true,
  },
  {
    key: "eid-al-fitr",
    name: "Eid-el-Fitr",
    on: islamic(10, 1),
    title: "Eid is around the corner",
    text: "Get your Eid Mubarak ready early, and enjoy the day with your people.",
    tone: "party",
    moon: true,
  },
  {
    key: "good-friday",
    name: "Good Friday",
    on: fromEaster(-2),
    title: "Good Friday is near",
    text: "You can prepare a thoughtful message ahead of the day.",
    tone: "calm",
  },
  {
    key: "easter",
    name: "Easter Sunday",
    on: fromEaster(0),
    title: "Easter is almost here",
    text: "Good news is meant to be shared. Get your Easter post ready.",
    tone: "party",
  },
  {
    key: "workers-day",
    name: "Workers' Day",
    on: fixed("05-01"),
    title: "Take the day off",
    text: "Schedule your Workers' Day post now and let Amplo do the work.",
    tone: "nation",
    nigeria: true,
  },
  {
    key: "eid-al-adha",
    name: "Eid-el-Kabir",
    on: islamic(12, 10),
    title: "Sallah is close",
    text: "Get your Eid-el-Kabir wishes ready before the celebrations start.",
    tone: "party",
    moon: true,
  },
  {
    key: "childrens-day",
    name: "Children's Day",
    on: fixed("05-27"),
    title: "One for the little ones",
    text: "Children's Day is close. Old school photos, anyone?",
    tone: "party",
    nigeria: true,
  },
  {
    key: "democracy-day",
    name: "Democracy Day",
    on: fixed("06-12"),
    title: "June 12 is close",
    text: "Mark Democracy Day with a message from your team.",
    tone: "nation",
    nigeria: true,
  },
  {
    key: "fathers-day",
    name: "Father's Day",
    on: nthSunday(6, 3),
    title: "Don't forget Dad",
    text: "He'll say he doesn't want a fuss. Post something anyway.",
    tone: "love",
  },
  {
    key: "maulud",
    name: "Eid-el-Maulud",
    on: islamic(3, 12),
    title: "Eid-el-Maulud is near",
    text: "You can prepare your message for the day ahead of time.",
    tone: "calm",
    moon: true,
  },
  {
    key: "independence-day",
    name: "Independence Day",
    on: fixed("10-01"),
    title: "Green and white season",
    text: "Nigeria's birthday is coming. Get your post ready before the parade.",
    tone: "nation",
    nigeria: true,
  },
  {
    key: "teachers-day",
    name: "World Teachers' Day",
    on: fixed("10-05"),
    title: "Thank a teacher",
    text: "Everyone remembers one. Give yours a shout-out.",
    tone: "love",
  },
  {
    key: "christmas",
    name: "Christmas Day",
    on: fixed("12-25"),
    title: "Christmas is almost here",
    text: "Your audience is already in the mood. Got something to say?",
    tone: "party",
  },
];

const daysBetween = (a: string, b: string) => Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400000);

/** Every occasion coming up in the reminder window (tomorrow to 10 days away), nearest first. */
export function occasionsAhead(today: string, timeZone: string): OccasionPrompt[] {
  const year = Number(today.slice(0, 4));
  const last = addDays(today, REMIND_DAYS);
  const years = last.slice(0, 4) === today.slice(0, 4) ? [year] : [year, year + 1];
  return years
    .flatMap((y) =>
      OCCASIONS.filter((o) => !o.nigeria || timeZone === "Africa/Lagos").map((o) => ({ o, date: o.on(y) })),
    )
    .filter((x): x is { o: Occasion; date: string } => !!x.date && x.date > today && x.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ o, date }) => {
      const days = daysBetween(today, date);
      return {
        key: o.key,
        date,
        name: o.name,
        title: o.title,
        text: o.text,
        tone: o.tone,
        moon: !!o.moon,
        day: toUTC(date).toLocaleDateString("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        }),
        countdown: days === 1 ? "Tomorrow" : `In ${days} days`,
      };
    });
}
