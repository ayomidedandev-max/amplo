import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { OnboardShell } from "@/components/onboard-shell";
import { requireAdmin } from "@/lib/workspace";
import { LogoPicker } from "./logo-picker";

export const metadata = { title: "Workspace icon" };

export default async function Icon() {
  const { org } = await requireAdmin();
  return (
    <OnboardShell step={4} back="/onboarding/details">
      <div className="stack-sm">
        <h1>Add a workspace icon</h1>
        <p className="muted">Your association&apos;s logo, so everyone knows which workspace they&apos;re in.</p>
      </div>
      <LogoPicker initialUrl={org.logo_url} initial={org.name.trim().charAt(0).toUpperCase() || "S"} />
      <Link href="/onboarding/connect" className="button block">
        Continue <ArrowRight aria-hidden="true" />
      </Link>
      <Link href="/onboarding/connect" className="muted" style={{ textAlign: "center" }}>
        Skip for now
      </Link>
    </OnboardShell>
  );
}
