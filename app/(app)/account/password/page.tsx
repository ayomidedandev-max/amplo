import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { NewPasswordForm } from "@/components/new-password-form";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Password" };

export default async function AccountPassword() {
  const { user } = await requireWorkspace();
  const hasPassword = !!user.user_metadata?.has_password;
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <Link href="/account/edit" className="back-link">
        <ArrowLeft aria-hidden="true" /> Edit account details
      </Link>
      <header className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <h1>{hasPassword ? "Change your password" : "Set a password"}</h1>
          <p className="muted">
            {hasPassword
              ? "Pick a new password for signing in with your email."
              : `Lets you sign in with ${user.email} and a password, as well as with Google.`}
          </p>
        </div>
      </header>
      <section className="card stack">
        <NewPasswordForm from="account" cancelHref="/account/edit" />
      </section>
    </div>
  );
}
