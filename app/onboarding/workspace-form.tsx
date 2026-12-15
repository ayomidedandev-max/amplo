"use client";

import { APP_NAME } from "@/lib/brand";
import { ArrowRight } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { createWorkspace, type WorkspaceState } from "./actions";

/** Step 2: just the name and what the organization does. */
export function WorkspaceForm({ another = false, yourName }: { another?: boolean; yourName?: string | null }) {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(createWorkspace, { status: "idle" });
  const [tz, setTz] = useState("Africa/Lagos");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos");
  }, []);
  return (
    <form action={action} className="form">
      {yourName !== undefined && (
        <label className="field">
          Your name
          <span className="hint">So your team sees a name, not your email</span>
          <input
            name="your_name"
            type="text"
            required
            maxLength={60}
            defaultValue={yourName ?? ""}
            placeholder="e.g. Ayomide Daniel"
          />
        </label>
      )}
      <label className="field">
        Workspace name
        <span className="hint">Usually your association&apos;s name</span>
        <input name="name" type="text" required maxLength={120} placeholder="e.g. Law Students' Association" />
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
      <input type="hidden" name="timezone" value={tz} />
      {another && <input type="hidden" name="another" value="1" />}
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Creating your workspace…" : "Continue"}
        <ArrowRight aria-hidden="true" />
      </button>
    </form>
  );
}
