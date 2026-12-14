import Link from "next/link";
import { getFavorites } from "@/lib/favorites";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { ComposeForm } from "./compose-form";

export const metadata = { title: "New post · Stack" };
// Publishing waits for Instagram to process the photo.
export const maxDuration = 60;

export default async function Compose() {
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const favorites = await getFavorites(user.id, org.id, org.timezone);
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, username")
    .eq("organization_id", org.id)
    .eq("platform", "instagram")
    .eq("status", "connected")
    .order("created_at");

  if (!accounts || accounts.length === 0) {
    return (
      <div className="page">
        <h1>New post</h1>
        <section className="card stack" style={{ maxWidth: 520 }}>
          <p>Connect an Instagram account before you post.</p>
          <Link className="button" href="/onboarding/connect" style={{ justifySelf: "start" }}>
            Connect Instagram
          </Link>
        </section>
      </div>
    );
  }
  return (
    <ComposeForm
      accounts={accounts as { id: string; username: string }[]}
      timeZone={org.timezone}
      minLocal={localNow(org.timezone)}
      favorites={favorites}
    />
  );
}

/** Current wall-clock time in the workspace's zone, as "YYYY-MM-DDTHH:mm" for the date picker. */
function localNow(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
