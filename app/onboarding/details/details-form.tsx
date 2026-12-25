"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { MenuSelect } from "@/components/grow-menu";
import { ORG_KINDS } from "@/lib/org-kinds";
import { saveWorkspace, type WorkspaceState } from "../actions";

const ZONES = [
  ["Africa/Lagos", "Lagos, Abuja (WAT)"],
  ["Africa/Accra", "Accra (GMT)"],
  ["Africa/Nairobi", "Nairobi (EAT)"],
  ["Africa/Johannesburg", "Johannesburg (SAST)"],
  ["Africa/Cairo", "Cairo (EET)"],
  ["Europe/London", "London"],
  ["America/New_York", "New York"],
];

type Defaults = {
  name: string;
  kind: string;
  kindOther: string;
  parent: string;
  description: string;
  timezone: string;
};

/** mode: "create" makes the workspace, "update" finishes setting one up, "edit" is from Settings. */
export function DetailsForm({
  mode,
  another = false,
  defaults,
  returnTo = "/settings",
}: {
  mode: "create" | "update" | "edit";
  another?: boolean;
  defaults: Defaults;
  /** Edit mode: where Save and Cancel go back to. */
  returnTo?: string;
}) {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(saveWorkspace, { status: "idle" });
  const [kind, setKind] = useState(defaults.kind);
  const [tz, setTz] = useState(defaults.timezone || "Africa/Lagos");
  useEffect(() => {
    // A new workspace starts in the time zone of the device setting it up.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!defaults.timezone) setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos");
  }, [defaults.timezone]);
  const zones = ZONES.some(([z]) => z === tz) ? ZONES : [[tz, tz], ...ZONES];

  return (
    <form action={action} className="form">
      {mode === "edit" && <input type="hidden" name="return_to" value={returnTo} />}
      <label className="field">
        Workspace name
        <span className="hint">Usually your organization&apos;s name</span>
        <input
          name="name"
          type="text"
          required
          maxLength={120}
          defaultValue={defaults.name}
          placeholder="e.g. Brightpath Consulting"
        />
      </label>
      <MenuSelect
        name="kind"
        label="What you do"
        required
        options={ORG_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        value={kind}
        onChange={setKind}
      />
      {kind === "other" && (
        <label className="field">
          Tell us in a few words
          <input
            name="kind_other"
            type="text"
            required
            maxLength={60}
            defaultValue={defaults.kindOther}
            placeholder="e.g. Fashion house"
            autoFocus
          />
        </label>
      )}
      <label className="field">
        <span>
          Part of a bigger organization? <span className="hint">Optional</span>
        </span>
        <span className="hint">A parent company, school or group you belong to</span>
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
          placeholder="e.g. Helping small businesses grow since 2015"
        />
      </label>
      <MenuSelect
        name="timezone"
        label="Time zone"
        hint="Scheduled posts go out at this local time"
        options={zones.map(([value, label]) => ({ value, label }))}
        value={tz}
        onChange={setTz}
      />
      {another && <input type="hidden" name="another" value="1" />}
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <button type="submit" className="block" disabled={pending}>
        {pending
          ? mode === "create"
            ? "Creating your workspace…"
            : "Saving…"
          : mode === "edit"
            ? "Save changes"
            : "Continue"}
        {mode !== "edit" && <ArrowRight aria-hidden="true" />}
      </button>
      {mode === "edit" && (
        <Link href={returnTo} className="button secondary block">
          Cancel
        </Link>
      )}
      {mode === "update" && (
        <Link href="/onboarding/icon" className="button skip block">
          Skip for now
        </Link>
      )}
    </form>
  );
}
