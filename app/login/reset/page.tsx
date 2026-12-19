import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { NewPasswordForm } from "@/components/new-password-form";
import { AuthDecor } from "@/components/shapes";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Set a new password" };

/** The reset email lands here (signed in for this one purpose by /auth/callback). */
export default async function Reset() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    redirect(
      `/login?error=${encodeURIComponent("That reset link has expired or was opened in another browser. Ask for a new one.")}`,
    );
  return (
    <main className="auth">
      <AuthDecor />
      <div className="auth-card">
        <div className="stack-sm">
          <span className="brand-name">
            <Logo height={30} />
          </span>
          <h1>Set a new password</h1>
          <p className="muted">For {user.email}. You&apos;ll stay signed in after you save it.</p>
        </div>
        <section className="card stack">
          <NewPasswordForm from="reset" />
        </section>
      </div>
    </main>
  );
}
