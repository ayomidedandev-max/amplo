import { ArrowRight } from "lucide-react";
import { OnboardShell } from "@/components/onboard-shell";
import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/workspace";
import { CopyLink, InviteForm, WhatsAppShare } from "@/app/(app)/settings/invite-form";
import { finishOnboarding } from "../actions";

export const metadata = { title: "Invite your team" };

export default async function Team() {
  const { org } = await requireAdmin();
  const supabase = await createClient();
  const { data: invites } = await supabase
    .from("invitations")
    .select("id, email, role, token, expires_at")
    .eq("organization_id", org.id)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });
  const pending = (invites ?? []).filter((i) => new Date(i.expires_at) > new Date());
  return (
    <OnboardShell step={6} back="/onboarding/connect">
      <div className="stack-sm">
        <h1>Invite your team</h1>
        <p className="muted">
          Social media is better together. Bring in the people who post for {org.name}: your comms team, marketing crew
          or anyone who helps out. You can always do this later in Settings.
        </p>
      </div>
      <InviteForm workspace={org.name} />
      {pending.length > 0 && (
        <div className="stack-sm">
          <span className="small muted">Invited</span>
          <ul className="list">
            {pending.map((i) => {
              const link = `${config.appUrl}/invite/${i.token}`;
              return (
                <li key={i.id} style={{ alignItems: "center", flexWrap: "wrap" }}>
                  <span className="item-body" style={{ flex: "1 1 200px", minWidth: 0 }}>
                    <b style={{ overflowWrap: "anywhere" }}>{i.email}</b>
                    <span className="small muted">{i.role === "admin" ? "Admin" : "Editor"}</span>
                  </span>
                  <span className="row-start" style={{ gap: 6 }}>
                    <CopyLink link={link} compact />
                    <WhatsAppShare link={link} workspace={org.name} />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <form action={finishOnboarding}>
        {pending.length > 0 ? (
          <button type="submit" className="block">
            Go to {org.name}
            <ArrowRight aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" className="skip block">
            Skip for now
          </button>
        )}
      </form>
    </OnboardShell>
  );
}
