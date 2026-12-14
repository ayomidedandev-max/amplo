import { APP_NAME } from "@/lib/brand";
import { redirect } from "next/navigation";
import { OnboardShell } from "@/components/onboard-shell";
import { getOrganization, requireUser } from "@/lib/workspace";
import { WorkspaceForm } from "./workspace-form";

export const metadata = { title: "Set up your workspace" };

export default async function Onboarding() {
  const user = await requireUser();
  if (await getOrganization(user.id)) redirect("/home");
  return (
    <OnboardShell step={2}>
      <div className="stack-sm">
        <p className="eyebrow desktop-only">Step 2 of 3</p>
        <h1>Set up your workspace</h1>
        <p className="muted">This is your association&apos;s home in {APP_NAME}. Your team will join it.</p>
      </div>
      <WorkspaceForm />
    </OnboardShell>
  );
}
