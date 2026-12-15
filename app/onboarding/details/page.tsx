import { OnboardShell } from "@/components/onboard-shell";
import { requireAdmin } from "@/lib/workspace";
import { DetailsForm } from "./details-form";

export const metadata = { title: "Workspace details" };

export default async function Details() {
  const { org } = await requireAdmin();
  return (
    <OnboardShell step={3} back={org.onboarded_at ? "/settings" : undefined}>
      <div className="stack-sm">
        <h1>{org.onboarded_at ? "Edit workspace" : `A few details about ${org.name}`}</h1>
        <p className="muted">These help your team and set the right time for scheduled posts.</p>
      </div>
      <DetailsForm
        defaults={{
          name: org.name,
          parent: org.parent_organization ?? "",
          description: org.description ?? "",
          timezone: org.timezone,
        }}
        editing={Boolean(org.onboarded_at)}
      />
    </OnboardShell>
  );
}
