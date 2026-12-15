"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { saveDetails, type WorkspaceState } from "../actions";

const ZONES = [
  ["Africa/Lagos", "Lagos, Abuja (WAT)"],
  ["Africa/Accra", "Accra (GMT)"],
  ["Africa/Nairobi", "Nairobi (EAT)"],
  ["Africa/Johannesburg", "Johannesburg (SAST)"],
  ["Africa/Cairo", "Cairo (EET)"],
  ["Europe/London", "London"],
  ["America/New_York", "New York"],
];

export function DetailsForm({
  defaults,
  editing = false,
}: {
  defaults: { name: string; parent: string; description: string; timezone: string };
  editing?: boolean;
}) {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(saveDetails, { status: "idle" });
  const zones = ZONES.some(([z]) => z === defaults.timezone)
    ? ZONES
    : [[defaults.timezone, defaults.timezone], ...ZONES];
  return (
    <form action={action} className="form">
      <label className="field">
        Workspace name
        <input name="name" type="text" required maxLength={120} defaultValue={defaults.name} />
      </label>
      <label className="field">
        <span>
          Company or organization <span className="hint">Optional</span>
        </span>
        <span className="hint">The school, company or body you belong to</span>
        <input
          name="parent"
          type="text"
          maxLength={160}
          defaultValue={defaults.parent}
          placeholder="e.g. University of Lagos"
        />
      </label>
      <label className="field">
        <span>
          Describe it in one line <span className="hint">Optional</span>
        </span>
        <input
          name="description"
          type="text"
          maxLength={280}
          defaultValue={defaults.description}
          placeholder="e.g. Representing law students at UNILAG since 1962"
        />
      </label>
      <label className="field">
        Time zone
        <span className="hint">Scheduled posts go out at this local time</span>
        <select name="timezone" defaultValue={defaults.timezone}>
          {zones.map(([z, label]) => (
            <option key={z} value={z}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending ? "Saving…" : editing ? "Save" : "Continue"}
        {!editing && <ArrowRight aria-hidden="true" />}
      </button>
      <Link href={editing ? "/settings" : "/onboarding/icon"} className="muted" style={{ textAlign: "center" }}>
        {editing ? "Cancel" : "Skip for now"}
      </Link>
    </form>
  );
}
