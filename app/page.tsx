import { AuthDecor } from "@/components/shapes";
import { Logo } from "@/components/logo";
import { APP_NAME } from "@/lib/brand";
import { Mail } from "lucide-react";
import Link from "next/link";
import { GoogleLogo } from "@/components/google-logo";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { missingEnv } from "@/lib/config";
import { getUser } from "@/lib/workspace";

export default async function Landing() {
  await connection(); // always render per request (sign-in state)
  const missing = missingEnv();
  if (missing.length === 0 && (await getUser())) redirect("/home");

  return (
    <main className="auth">
      <AuthDecor />
      <div className="auth-card">
        <div className="stack-sm">
          <span className="brand-name">
            <Logo height={44} />
          </span>
          <h1>Write once. Post everywhere.</h1>
          <p className="muted">
            Social media made simple for teams of every kind. Plan it once, pick a time, and let {APP_NAME} get it out
            there for you.
          </p>
        </div>
        {missing.length > 0 ? (
          <section className="card stack-sm">
            <h2>Setup needed</h2>
            <p className="small">Add these settings in Vercel, then redeploy:</p>
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
              {missing.map((m) => (
                <li key={m}>
                  <code>{m}</code>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <div className="stack-sm">
            <a className="button secondary block google" href="/auth/google">
              <GoogleLogo />
              Continue with Google
            </a>
            <Link className="button block" href="/login#email">
              <Mail aria-hidden="true" />
              Use email
            </Link>
            <p className="small muted" style={{ textAlign: "center" }}>
              New or returning, it&apos;s the same button. No password needed.
            </p>
          </div>
        )}
        <p className="small muted" style={{ textAlign: "center" }}>
          <Link href="/privacy" className="muted">
            Privacy policy
          </Link>{" "}
          ·{" "}
          <Link href="/data-deletion" className="muted">
            Data deletion
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="muted">
            Terms
          </Link>
        </p>
      </div>
    </main>
  );
}
