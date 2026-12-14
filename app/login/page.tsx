import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · Stack" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const next = typeof params.next === "string" ? params.next : undefined;
  const email = typeof params.email === "string" ? params.email : undefined;
  return (
    <main className="auth">
      <div className="auth-card">
        <div className="stack-sm">
          <span className="brand-name" style={{ fontSize: 22 }}>
            Stack
          </span>
          <h1>Sign in</h1>
          <p className="muted">
            {next?.startsWith("/invite/")
              ? "Sign in to accept your invite. No password needed; we'll email you a link."
              : "No password needed. We'll email you a link."}
          </p>
        </div>
        {error && <p className="notice error">{error}</p>}
        <section className="card">
          <LoginForm next={next} email={email} />
        </section>
        <p className="small muted" style={{ textAlign: "center" }}>
          New here? The same link creates your account.
        </p>
      </div>
    </main>
  );
}
