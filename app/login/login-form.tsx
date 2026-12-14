"use client";

import { useActionState } from "react";
import { sendSignInLink, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendSignInLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="notice success">
        Check <b>{state.email}</b> for a sign-in link. Open it in this same browser. (It can take a minute; check spam
        too.)
      </div>
    );
  }

  return (
    <form action={action} className="stack-form">
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
    </form>
  );
}
