"use client";

import { MailCheck, Send } from "lucide-react";
import { useActionState } from "react";
import { sendPasswordReset, type AuthState } from "../password-actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(sendPasswordReset, { status: "idle" });
  if (state.status === "check-email") {
    return (
      <div className="stack-sm check-email">
        <span className="check-icon" aria-hidden="true">
          <MailCheck />
        </span>
        <h2>Check your email</h2>
        <p>
          If <b>{state.email}</b> has an Amplo account, a link to reset your password is on its way.
        </p>
        <p className="small muted">Open it in this same browser. It works once and expires after an hour.</p>
      </div>
    );
  }
  return (
    <form action={action} className="form">
      <label className="field">
        Email
        <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
        <Send aria-hidden="true" />
      </button>
    </form>
  );
}
