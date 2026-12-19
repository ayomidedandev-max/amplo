import { PhotoPicker } from "@/components/photo-picker";
import { redirect } from "next/navigation";
import { OnboardShell } from "@/components/onboard-shell";
import { getOrganization, requireUser } from "@/lib/workspace";
import { chosenName, jobTitle, userPhoto } from "@/lib/names";
import { AboutForm } from "./about-form";

export const metadata = { title: "About you" };

/** Step 2: the person first (name and role), then their workspace on the next step. */
export default async function Onboarding({ searchParams }: PageProps<"/onboarding">) {
  // "Create a new workspace" from the account screen skips straight to the workspace step.
  if ((await searchParams).new === "1") redirect("/onboarding/details?new=1");
  const user = await requireUser();
  const org = await getOrganization(user.id);
  if (org?.onboarded_at) redirect("/home");
  return (
    <OnboardShell step={2}>
      <div className="stack-sm">
        <h1>First, a little about you</h1>
        <p className="muted">Let&apos;s put a name and face to your posts. You can change this anytime.</p>
      </div>
      <PhotoPicker initialUrl={userPhoto(user)} name={chosenName(user) || user.email || "?"} />
      <AboutForm name={chosenName(user)} role={jobTitle(user)} />
    </OnboardShell>
  );
}
