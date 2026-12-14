import { redirect } from "next/navigation";
import { getOrganization, requireUser } from "@/lib/workspace";
import { WorkspaceForm } from "./workspace-form";

export const metadata = { title: "Set up your workspace · Stack" };

export default function Onboarding() {
  return (
    <main>
      <p className="step">Step 1 of 2</p>
      <h1>Set up your workspace</h1>
      <p className="sub">This is your association&apos;s home in Stack. Your team will join it.</p>
      <section className="card">
          <Gate />
      </section>
    </main>
  );
}

async function Gate() {
  const user = await requireUser();
  if (await getOrganization(user.id)) redirect("/home");
  return <WorkspaceForm />;
}
