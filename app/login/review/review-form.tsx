"use client";

import { useActionState } from "react";
import { reviewerSignIn, type ReviewState } from "./actions";

export function ReviewForm() {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewerSignIn, { status: "idle" });
  return (
    <form action={action} className="form">
      <label className="field">
        Email
        <input name="email" type="email" required autoComplete="username" />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" required autoComplete="current-password" />
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
