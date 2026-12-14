// Learns when someone usually schedules posts, so the picker can suggest those times first.
import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Favorites = {
  times: string[]; // "HH:mm", most used first
  weekdaySlot: { weekday: number; time: string } | null; // e.g. Saturdays at 10:00
};

function wallParts(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const minutes = Math.round(Number(get("minute")) / 15) * 15;
  const hour = (Number(get("hour")) + (minutes === 60 ? 1 : 0)) % 24;
  const time = `${String(hour).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { time, weekday };
}

export async function getFavorites(userId: string, organizationId: string, timeZone: string): Promise<Favorites> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("posts")
    .select("scheduled_at")
    .eq("organization_id", organizationId)
    .eq("created_by", userId)
    .not("scheduled_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(60);

  const timeCounts = new Map<string, number>();
  const slotCounts = new Map<string, number>();
  for (const row of data ?? []) {
    const { time, weekday } = wallParts(row.scheduled_at as string, timeZone);
    timeCounts.set(time, (timeCounts.get(time) ?? 0) + 1);
    const slot = `${weekday}|${time}`;
    slotCounts.set(slot, (slotCounts.get(slot) ?? 0) + 1);
  }
  // A time becomes a "favourite" once it's been chosen at least twice.
  const times = [...timeCounts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([t]) => t);
  const topSlot = [...slotCounts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])[0];
  const weekdaySlot = topSlot ? { weekday: Number(topSlot[0].split("|")[0]), time: topSlot[0].split("|")[1] } : null;
  return { times, weekdaySlot };
}
