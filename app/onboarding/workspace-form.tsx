"use client";

import { useActionState } from "react";
import { createWorkspace, type WorkspaceState } from "./actions";

export function WorkspaceForm() {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(createWorkspace, { status: "idle" });
  return (
    <form action={action} className="stack-form">
      <label>
        Association name
        <input name="name" required maxLength={120} placeholder="e.g. Law Students' Association" />
      </label>
      <label>
        Company or organization <span className="hint">The school, company or body you belong to</span>
        <input name="parent" maxLength={160} placeholder="e.g. University of Lagos" />
      </label>
      <label>
        What does your organization do? <span className="hint">Helps Stack suggest post ideas later</span>
        <select name="kind" defaultValue="student_association">
          <option value="student_association">Student association or club</option>
          <option value="faith_group">Faith group</option>
          <option value="non_profit">Non-profit or NGO</option>
          <option value="small_business">Small business</option>
          <option value="other">Other</option>
        </select>
        <input name="description" maxLength={280} placeholder="Optional: describe it in one line" />
      </label>
      <label>
        Time zone <span className="hint">Used for scheduling</span>
        <select name="timezone" defaultValue="Africa/Lagos">
          <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
          <option value="Africa/Accra">Africa/Accra (GMT)</option>
          <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
          <option value="Africa/Johannesburg">Africa/Johannesburg (SAST)</option>
          <option value="Europe/London">Europe/London</option>
        </select>
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Continue"}
      </button>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
    </form>
  );
}
