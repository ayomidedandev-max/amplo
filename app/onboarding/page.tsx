import { APP_NAME } from "@/lib/brand";
import { redirect } from "next/navigation";
import { OnboardShell } from "@/components/onboard-shell";
import { getOrganization, requireUser } from "@/lib/workspace";
import { WorkspaceForm } from "./workspace-form";

export const metadata = { title: "Name your workspace" };

export default async function Onboarding() {
  const user = await requireUser();
  const org = await getOrganization(user.id);
  if (org) redirect(org.onboarded_at ? "/home" : "/onboarding/details");
  return (
    <OnboardShell step={2}>
      <div className="stack-sm">
        <h1>Name your workspace</h1>
        <p className="muted">This is your association&apos;s home in {APP_NAME}. Your team will join it.</p>
      </div>
      <WorkspaceForm />
    </OnboardShell>
  );
}
