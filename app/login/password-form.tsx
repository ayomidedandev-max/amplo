"use client";

import { ArrowRight, MailCheck } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { PasswordField } from "@/components/password-field";
import { resendConfirmation, signInWithPassword, signUpWithPassword, type AuthState } from "./password-actions";

function Resend({ email, next }: { email: string; next?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(resendConfirmation, { status: "idle" });
  if (state.status === "resent") return <p className="small muted">Sent again to {state.email}.</p>;
  return (
    <form action={action}>
      <input type="hidden" name="email" value={email} />
      {next && <input type="hidden" name="next" value={next} />}
      <button type="submit" className="ghost small" disabled={pending}>
        {pending ? "Sending…" : "Send the confirmation email again"}
      </button>
      {state.status === "error" && <p className="small danger-text">{state.message}</p>}
    </form>
  );
}

export function PasswordForm({ mode, next, email }: { mode: "signin" | "signup"; next?: string; email?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === "signup" ? signUpWithPassword : signInWithPassword,
    { status: "idle" },
  );
  // Kept in state so a wrong password doesn't wipe the email you typed.
  const [typedEmail, setTypedEmail] = useState(email ?? "");

  if (state.status === "check-email") {
    return (
      <div className="stack-sm check-email">
        <span className="check-icon" aria-hidden="true">
          <MailCheck />
        </span>
        <h2>Confirm your email</h2>
        <p>
          We sent a link to <b>{state.email}</b>. Tap it to finish creating your account.
        </p>
        <p className="small muted">
          Open it in this same browser. Can&apos;t find it? Check spam, or wait a minute and send it again.
        </p>
        <Resend email={state.email} next={next} />
      </div>
    );
  }

  return (
    <form action={action} className="form">
      <label className="field">
        Email
        <input
          name="email"
          type="email"
          autoComplete={mode === "signup" ? "email" : "username"}
          required
          placeholder="you@example.com"
          value={typedEmail}
          onChange={(e) => setTypedEmail(e.target.value)}
        />
      </label>
      {next && <input type="hidden" name="next" value={next} />}
      <PasswordField
        newPassword={mode === "signup"}
        label={mode === "signup" ? "Create a password" : "Password"}
        extra={
          mode === "signin" ? (
            <Link href="/login/forgot" className="small">
              Forgot password?
            </Link>
          ) : undefined
        }
      />
      {state.status === "error" && (
        <div className="notice error stack-sm" role="alert">
          <span>{state.message}</span>
          {state.unconfirmed && <Resend email={state.unconfirmed} next={next} />}
        </div>
      )}
      <button type="submit" className="block" disabled={pending}>
        {pending
          ? mode === "signup"
            ? "Creating your account…"
            : "Signing in…"
          : mode === "signup"
            ? "Create account"
            : "Sign in"}
        <ArrowRight aria-hidden="true" />
      </button>
      {mode === "signup" && (
        <p className="small muted" style={{ margin: 0 }}>
          By creating an account you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy policy</a>.
        </p>
      )}
    </form>
  );
}
