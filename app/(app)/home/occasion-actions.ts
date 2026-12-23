"use server";

import { redirect } from "next/navigation";
import { localParts, nowMs } from "@/lib/local-time";
import { occasionsAhead } from "@/lib/occasions";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/workspace";

/** Remembers the answer to a holiday reminder. "Schedule a post" then opens New post on that day. */
export async function answerOccasion(key: string, date: string, schedule: boolean) {
  const { user, org } = await requireWorkspace();
  const today = localParts(new Date(nowMs()), org.timezone).date;
  // Only days Amplo is really reminding about right now.
  const found = occasionsAhead(today, org.timezone).find((o) => o.key === key && o.date === date);
  if (found) {
    const { error } = await createAdminClient()
      .from("occasion_answers")
      .upsert(
        { user_id: user.id, organization_id: org.id, occasion: found.key, occasion_date: found.date },
        { onConflict: "user_id,organization_id,occasion,occasion_date" },
      );
    if (error) console.error("occasion answer", error.message);
  }
  if (schedule) redirect(found ? `/compose?date=${found.date}` : "/compose");
}
