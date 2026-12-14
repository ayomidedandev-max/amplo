import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { ComposeForm } from "./compose-form";

export const metadata = { title: "New post · Stack" };
// Publishing waits for Instagram to process the photo.
export const maxDuration = 60;

export default function Compose() {
  return (
    <>
      <h1>New post</h1>
        <ComposeContent />
    </>
  );
}

async function ComposeContent() {
  const { org } = await requireWorkspace();
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, username")
    .eq("organization_id", org.id)
    .eq("platform", "instagram")
    .eq("status", "connected")
    .order("created_at");

  if (!accounts || accounts.length === 0) {
    return (
      <section className="card">
        <p>Connect an Instagram account before posting.</p>
        <a className="button" href="/onboarding/connect">
          Connect Instagram
        </a>
      </section>
    );
  }
  return (
    <section className="card">
      <ComposeForm accounts={accounts as { id: string; username: string }[]} />
    </section>
  );
}
