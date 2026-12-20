// Home greetings: a fresh line each visit, picked from ones that suit the time of day (and the day).

const POOLS: { from: number; to: number; lines: string[] }[] = [
  {
    from: 0,
    to: 4,
    lines: [
      "Burning the midnight oil, {name}?",
      "Still up, {name}?",
      "Night owl mode, {name}?",
      "The quiet hours are yours, {name}.",
    ],
  },
  {
    from: 4,
    to: 7,
    lines: [
      "Up early, {name}?",
      "Rise and shine, {name}!",
      "Early bird gets the reach, {name}.",
      "Beating the sunrise, {name}?",
    ],
  },
  {
    from: 7,
    to: 11,
    lines: [
      "Good morning, {name}!",
      "Rise and shine, creative!",
      "Fresh day, fresh posts, {name}.",
      "Coffee first, then content, {name}?",
      "Morning, {name}. Let's make some noise.",
    ],
  },
  {
    from: 11,
    to: 14,
    lines: [
      "Midday work and brunch, boss?",
      "Lunch break or posting break, {name}?",
      "Halfway through the day, {name}.",
      "Keeping the momentum going, {name}?",
    ],
  },
  {
    from: 14,
    to: 17,
    lines: [
      "Good afternoon, {name}!",
      "Afternoon push, {name}?",
      "Still going strong, {name}?",
      "Perfect time to plan ahead, {name}.",
    ],
  },
  {
    from: 17,
    to: 21,
    lines: [
      "Good evening, {name}!",
      "Evening, {name}. Prime time for posting.",
      "Winding down or warming up, {name}?",
      "Golden hour, {name}.",
    ],
  },
  {
    from: 21,
    to: 24,
    lines: [
      "Working late, {name}?",
      "One more post before bed, {name}?",
      "Night shift, {name}?",
      "Late-night ideas are often the best ones, {name}.",
    ],
  },
];

/** Lines that only show on certain days (mixed in with the usual ones). */
function dayLines(weekday: number, hour: number): string[] {
  if (weekday === 1 && hour >= 5 && hour < 12) return ["New week, new wins, {name}.", "Monday mode on, {name}?"];
  if (weekday === 5 && hour >= 12 && hour < 21) return ["Happy Friday, {name}!", "Ending the week strong, {name}?"];
  if ((weekday === 6 || weekday === 0) && hour >= 8 && hour < 21)
    return ["Weekend mode, {name}?", "No rest for the creative, {name}?"];
  return [];
}

export function homeGreeting(name: string, timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", weekday: "short", timeZone })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => ((acc[p.type] = p.value), acc), {});
  const hour = Number(parts.hour) % 24;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  const pool = POOLS.find((p) => hour >= p.from && hour < p.to)?.lines ?? ["Hello, {name}!"];
  const lines = [...pool, ...dayLines(weekday, hour)];
  const line = lines[Math.floor(Math.random() * lines.length)];
  return line.replace("{name}", name);
}
