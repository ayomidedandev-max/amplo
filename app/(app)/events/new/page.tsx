import Link from "next/link";
import { localParts } from "@/lib/local-time";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { NewEventForm } from "./event-form";

export const metadata = { title: "New event" };
export const maxDuration = 60;

export default async function NewEvent() {
  const { org } = await requireWorkspace();
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, username, platform")
    .eq("organization_id", org.id)
    .neq("platform", "tiktok") // TikTok needs per-post choices; add TikTok posts from New post for now
    .in("status", ["connected", "expiring"])
    .order("created_at");
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>New event</h1>
          <p className="muted">Tell us about the event and we&apos;ll plan its posts.</p>
        </div>
      </header>
      {accounts && accounts.length > 0 ? (
        <NewEventForm
          accounts={accounts as { id: string; username: string; platform: string }[]}
          minDate={localParts(new Date(), org.timezone).date}
        />
      ) : (
        <section className="card stack" style={{ maxWidth: 520 }}>
          <p>Connect an account first, so the campaign has somewhere to post.</p>
          <Link className="button" href="/onboarding/connect" style={{ justifySelf: "start" }}>
            Connect an account
          </Link>
        </section>
      )}
    </div>
  );
}
