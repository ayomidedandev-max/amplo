import { redirect } from "next/navigation";
import { connection } from "next/server";
import { missingEnv } from "@/lib/config";
import { getUser } from "@/lib/workspace";

export default function Landing() {
  return (
    <main>
      <h1>Stack</h1>
      <p className="sub">Write once, post everywhere. Social media made simple for student associations.</p>
        <LandingContent />
      <footer>
        <a href="/privacy">Privacy policy</a> · <a href="/data-deletion">Data deletion</a>
      </footer>
    </main>
  );
}

async function LandingContent() {
  await connection(); // always render per request (sign-in state)
  const missing = missingEnv();
  if (missing.length > 0) {
    return (
      <section className="card">
        <h2>Setup needed</h2>
        <p>Add these settings in Vercel, then redeploy:</p>
        <ul className="checklist">
          {missing.map((m) => (
            <li key={m}>
              <code>{m}</code>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  const user = await getUser();
  if (user) redirect("/home");
  return (
    <section className="card">
      <h2>Get started</h2>
      <p>Sign in with your email. We&apos;ll send you a link, so there&apos;s no password to remember.</p>
      <a className="button" href="/login">
        Sign in
      </a>
    </section>
  );
}
