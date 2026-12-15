"use client";

import { Mail } from "lucide-react";
import { useActionState } from "react";
import { sendSignInLink, type LoginState } from "./actions";

export function LoginForm({ next, email }: { next?: string; email?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendSignInLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="stack-sm">
        <h2>Check your email</h2>
        <p>
          We sent a sign-in link to <b>{state.email}</b>.
        </p>
        <p className="small muted">
          Open it in this same browser. On a phone, if your email app opens links inside itself, long-press the link and
          choose &quot;Open in browser&quot;. Can&apos;t find it? Check spam.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="form" id="email">
      <label className="field">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          defaultValue={email}
        />
        {next && <input type="hidden" name="next" value={next} />}
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
        <Mail aria-hidden="true" />
      </button>
    </form>
  );
}
