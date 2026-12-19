import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { AuthDecor } from "@/components/shapes";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Reset your password" };

export default function Forgot() {
  return (
    <main className="auth">
      <AuthDecor />
      <div className="auth-card">
        <div className="stack-sm">
          <span className="brand-name">
            <Logo height={30} />
          </span>
          <h1>Forgot your password?</h1>
          <p className="muted">No worries. Enter your email and we&apos;ll send you a link to set a new one.</p>
        </div>
        <section className="card stack">
          <ForgotForm />
        </section>
        <Link href="/login" className="back-link" style={{ justifySelf: "center" }}>
          <ArrowLeft aria-hidden="true" /> Back to sign in
        </Link>
      </div>
    </main>
  );
}
