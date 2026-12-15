"use client";

import { APP_NAME } from "@/lib/brand";
import { useActionState } from "react";
import { createWorkspace, type WorkspaceState } from "./actions";

export function WorkspaceForm() {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(createWorkspace, { status: "idle" });
  return (
    <form action={action} className="form">
      <label className="field">
        Association name
        <input name="name" type="text" required maxLength={120} placeholder="e.g. Law Students' Association" />
      </label>
      <label className="field">
        Company or organization
        <span className="hint">The school, company or body you belong to</span>
        <input name="parent" type="text" maxLength={160} placeholder="e.g. University of Lagos" />
      </label>
      <label className="field">
        What does your organization do?
        <span className="hint">Helps {APP_NAME} suggest post ideas later</span>
        <select name="kind" defaultValue="student_association">
          <option value="student_association">Student association or club</option>
          <option value="faith_group">Faith group</option>
          <option value="non_profit">Non-profit or NGO</option>
          <option value="small_business">Small business</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label className="field">
        <span>
          Describe it in one line <span className="hint">Optional</span>
        </span>
        <input
          name="description"
          type="text"
          maxLength={280}
          placeholder="e.g. Representing law students at UNILAG since 1962"
        />
      </label>
      <label className="field">
        Time zone
        <span className="hint">Used for scheduling</span>
        <select name="timezone" defaultValue="Africa/Lagos">
          <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
          <option value="Africa/Accra">Africa/Accra (GMT)</option>
          <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
          <option value="Africa/Johannesburg">Africa/Johannesburg (SAST)</option>
          <option value="Europe/London">Europe/London</option>
        </select>
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Creating your workspace…" : "Continue"}
      </button>
    </form>
  );
}
