import { redirect } from "next/navigation";
import { OnboardShell } from "@/components/onboard-shell";
import { getOrganization, requireUser } from "@/lib/workspace";
import { DetailsForm } from "./details-form";

export const metadata = { title: "Your workspace" };

/** Step 3: the workspace. Creates it the first time; edits it afterwards (also used from Settings). */
export default async function Details({ searchParams }: PageProps<"/onboarding/details">) {
  const another = (await searchParams).new === "1";
  const user = await requireUser();
  const org = another ? null : await getOrganization(user.id);
  if (org && org.role !== "admin") redirect("/home");
  const editing = Boolean(org?.onboarded_at);

  const title = another
    ? "Create a new workspace"
    : editing
      ? "Edit workspace"
      : org
        ? "Your workspace"
        : "Now, let's set up your workspace";
  const sub = another
    ? "A separate space for another organization, with its own accounts, posts and team."
    : editing
      ? "Changes show for everyone in this workspace."
      : "This is where your organization lives in Amplo. Your team will join you here.";

  return (
    <OnboardShell step={3} back={another ? "/account" : editing ? "/settings" : "/onboarding"}>
      <div className="stack-sm">
        <h1>{title}</h1>
        <p className="muted">{sub}</p>
      </div>
      <DetailsForm
        mode={org ? (editing ? "edit" : "update") : "create"}
        another={another}
        defaults={{
          name: org?.name ?? "",
          kind: org?.kind ?? "",
          kindOther: org?.kind_other ?? "",
          parent: org?.parent_organization ?? "",
          description: org?.description ?? "",
          timezone: org?.timezone ?? "",
        }}
      />
    </OnboardShell>
  );
}
