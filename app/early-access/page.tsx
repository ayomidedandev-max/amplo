import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { EarlyAccessForm } from "@/components/early-access-form";
import { getUser } from "@/lib/workspace";

export const metadata = { title: "Get early access" };

/** The website's early access form on its own page, so signed-in people can reach it too. */
export default async function EarlyAccessPage() {
  const signedIn = !!(await getUser());
  return (
    <main className="early-page">
      <Link href={signedIn ? "/onboarding/connect" : "/"} className="back-link">
        <ArrowLeft aria-hidden="true" /> Back
      </Link>
      <div className="stack-sm">
        <h1>Get early access</h1>
        <p className="muted">
          Instagram and TikTok are opening a few people at a time. Tell us what you use and we&apos;ll email you when
          there&apos;s a spot.
        </p>
      </div>
      <EarlyAccessForm signedIn={signedIn} />
    </main>
  );
}
