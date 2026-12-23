import "server-only";
import { addDays } from "./calendar";
import { localParts, nowMs } from "./local-time";
import { occasionsAhead, type OccasionPrompt } from "./occasions";
import { createAdminClient } from "./supabase/admin";
import { zonedTimeToUtc } from "./time";

/** After answering one reminder, the next one waits this long, so they never pile up. */
const REST_HOURS = 20;

/** The one holiday reminder to show this person on Home now, if any. */
export async function occasionFor(
  userId: string,
  org: { id: string; timezone: string },
): Promise<OccasionPrompt | null> {
  const today = localParts(new Date(nowMs()), org.timezone).date;
  const ahead = occasionsAhead(today, org.timezone);
  if (!ahead.length) return null;

  const admin = createAdminClient();
  const from = zonedTimeToUtc(`${ahead[0].date}T00:00`, org.timezone)!.toISOString();
  const to = zonedTimeToUtc(`${addDays(ahead[ahead.length - 1].date, 1)}T00:00`, org.timezone)!.toISOString();
  const [answers, planned] = await Promise.all([
    admin
      .from("occasion_answers")
      .select("occasion, occasion_date, created_at")
      .eq("user_id", userId)
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("posts")
      .select("scheduled_at")
      .eq("organization_id", org.id)
      .eq("status", "scheduled")
      .is("deleted_at", null)
      .gte("scheduled_at", from)
      .lt("scheduled_at", to)
      .limit(500),
  ]);
  // Can't tell what was answered? Stay quiet rather than nag.
  if (answers.error || planned.error) return null;
  const latest = answers.data[0]?.created_at;
  if (latest && nowMs() - new Date(latest).getTime() < REST_HOURS * 3600000) return null;

  const answered = new Set(answers.data.map((a) => `${a.occasion}|${a.occasion_date}`));
  // Something already scheduled for that day counts as sorted.
  const busy = new Set(planned.data.map((p) => localParts(p.scheduled_at as string, org.timezone).date));
  return ahead.find((o) => !answered.has(`${o.key}|${o.date}`) && !busy.has(o.date)) ?? null;
}
