"use client";

import { ArrowRight } from "lucide-react";
import { useActionState } from "react";
import { saveAboutYou, type WorkspaceState } from "./actions";

export function AboutForm({ name, role }: { name: string | null; role: string | null }) {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(saveAboutYou, { status: "idle" });
  return (
    <form action={action} className="form">
      <label className="field">
        Your name
        <span className="hint">What your team sees instead of your email</span>
        <input
          name="your_name"
          type="text"
          required
          maxLength={60}
          defaultValue={name ?? ""}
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
          defaultValue={role ?? ""}
          placeholder="e.g. Social media manager"
          autoComplete="organization-title"
        />
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Saving…" : "Continue"}
        <ArrowRight aria-hidden="true" />
      </button>
    </form>
  );
}
