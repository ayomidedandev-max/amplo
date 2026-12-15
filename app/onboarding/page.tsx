import { APP_NAME } from "@/lib/brand";
import { redirect } from "next/navigation";
import { OnboardShell } from "@/components/onboard-shell";
import { getOrganization, requireUser } from "@/lib/workspace";
import { chosenName } from "@/lib/names";
import { WorkspaceForm } from "./workspace-form";

export const metadata = { title: "Name your workspace" };

export default async function Onboarding({ searchParams }: PageProps<"/onboarding">) {
  const another = (await searchParams).new === "1";
  const user = await requireUser();
  const org = await getOrganization(user.id);
  if (org && !another) redirect(org.onboarded_at ? "/home" : "/onboarding/details");
  return (
    <OnboardShell step={2} back={another ? "/account" : undefined}>
      <div className="stack-sm">
        <h1>{another ? "Create a new workspace" : "Name your workspace"}</h1>
        <p className="muted">
          {another ? (
            "A separate space for another association or club, with its own accounts, posts and team."
          ) : (
            <>This is your association&apos;s home in {APP_NAME}. Your team will join it.</>
          )}
        </p>
      </div>
      <WorkspaceForm another={another} yourName={another ? undefined : chosenName(user)} />
    </OnboardShell>
  );
}
