import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoPicker } from "@/app/onboarding/icon/logo-picker";
import { DetailsForm } from "@/app/onboarding/details/details-form";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Edit workspace" };

/** One place to change the workspace: icon, name and details. Admins only. */
export default async function EditWorkspace({ searchParams }: PageProps<"/account/workspace">) {
  const { org } = await requireWorkspace();
  if (org.role !== "admin") redirect("/settings");
  const back = (await searchParams).from === "settings" ? "/settings" : "/account";
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <Link href={back} className="back-link">
        <ArrowLeft aria-hidden="true" /> {back === "/settings" ? "Settings" : "Account & workspaces"}
      </Link>
      <header className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <h1>Edit workspace</h1>
          <p className="muted">Changes show for everyone in {org.name}.</p>
        </div>
      </header>
      <section className="card stack">
        <LogoPicker centered initialUrl={org.logo_url} initial={org.name.trim().charAt(0).toUpperCase() || "A"} />
        <DetailsForm
          mode="edit"
          returnTo={back}
          defaults={{
            name: org.name,
            kind: org.kind ?? "",
            kindOther: org.kind_other ?? "",
            parent: org.parent_organization ?? "",
            description: org.description ?? "",
            timezone: org.timezone ?? "",
          }}
        />
      </section>
    </div>
  );
}
