import { AuthDecor } from "@/components/shapes";
import { Logo } from "@/components/logo";
import { GoogleLogo } from "@/components/google-logo";
import { passwordLoginOn } from "@/lib/config";
import { LoginForm } from "./login-form";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const next = typeof params.next === "string" ? params.next : undefined;
  const email = typeof params.email === "string" ? params.email : undefined;
  const notice = typeof params.notice === "string" ? params.notice : null;
  if (passwordLoginOn()) {
    const signup = params.mode === "signup";
    const invite = next?.startsWith("/invite/");
    const keep = (mode?: string) => {
      const sp = new URLSearchParams();
      if (mode) sp.set("mode", mode);
      if (next) sp.set("next", next);
      if (email) sp.set("email", email);
      const q = sp.toString();
      return `/login${q ? `?${q}` : ""}`;
    };
    return (
      <main className="auth">
        <AuthDecor />
        <div className="auth-card">
          <div className="stack-sm">
            <span className="brand-name">
              <Logo height={30} />
            </span>
            <h1>{signup ? "Create your account" : "Welcome back"}</h1>
            <p className="muted">
              {invite
                ? `${signup ? "Create an account" : "Sign in"} to accept your invite${email ? ` with ${email}` : ""}.`
                : signup
                  ? "Join in a minute. Your whole team, every account, one place."
                  : "Good to see you. Let's get your next post out."}
            </p>
          </div>
          {error && <p className="notice error">{error}</p>}
          {notice === "reset" && <p className="notice success">Your password is set. Sign in with it.</p>}
          {notice === "signed-out" && <p className="notice success">You&apos;re signed out. See you soon.</p>}
          <section className="card stack">
            <PasswordForm key={signup ? "up" : "in"} mode={signup ? "signup" : "signin"} next={next} email={email} />
            <div className="divider">
              <span>or</span>
            </div>
            <a
              className="button secondary block google"
              href={`/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`}
            >
              <GoogleLogo />
              Continue with Google
            </a>
          </section>
          <p className="small muted" style={{ textAlign: "center" }}>
            {signup ? (
              <>
                Already have an account? <a href={keep()}>Sign in</a>
              </>
            ) : (
              <>
                New to Amplo? <a href={keep("signup")}>Create an account</a>
              </>
            )}
          </p>
        </div>
      </main>
    );
  }
  return (
    <main className="auth">
      <AuthDecor />
      <div className="auth-card">
        <div className="stack-sm">
          <span className="brand-name">
            <Logo height={30} />
          </span>
          <h1>Sign in</h1>
          <p className="muted">
            {next?.startsWith("/invite/")
              ? `Sign in to accept your invite${email ? ` with ${email}` : ""}. No password needed.`
              : "No password needed."}
          </p>
        </div>
        {error && <p className="notice error">{error}</p>}
        {notice === "signed-out" && <p className="notice success">You&apos;re signed out. See you soon.</p>}
        <section className="card stack">
          <LoginForm next={next} email={email} />
          <div className="divider">
            <span>or</span>
          </div>
          <a
            className="button secondary block google"
            href={`/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`}
          >
            <GoogleLogo />
            Continue with Google
          </a>
        </section>
        <p className="small muted" style={{ textAlign: "center" }}>
          New here? The same link creates your account.
        </p>
      </div>
    </main>
  );
}
