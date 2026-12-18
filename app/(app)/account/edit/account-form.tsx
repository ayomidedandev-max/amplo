"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveAccount, type AccountState } from "../actions";

export function AccountForm({ name, role, email }: { name: string; role: string; email: string }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(saveAccount, { status: "idle" });
  return (
    <form action={action} className="form">
      <label className="field">
        Your name
        <span className="hint">What your team sees instead of your email</span>
        <input
          name="display_name"
          type="text"
          required
          maxLength={60}
          defaultValue={name}
          placeholder="e.g. Ayomide Daniel"
          autoComplete="name"
        />
      </label>
      <label className="field">
        <span>
          Your role <span className="hint">Optional</span>
        </span>
        <input
          name="job_title"
          type="text"
          maxLength={60}
          defaultValue={role}
          placeholder="e.g. Social media manager"
          autoComplete="organization-title"
        />
      </label>
      <label className="field">
        Email
        <span className="hint">
          Changing your email is coming soon, once Amplo can send emails from its own domain.
        </span>
        <input type="email" value={email} readOnly disabled />
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <div className="form-actions">
        <button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </button>
        <Link href="/account" className="button secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
