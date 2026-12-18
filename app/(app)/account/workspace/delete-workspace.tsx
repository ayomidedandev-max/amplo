"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { deleteWorkspace, type DeleteState } from "@/app/onboarding/actions";

/** Danger zone: type the workspace's name to unlock the delete button. */
export function DeleteWorkspace({ name, memberCount }: { name: string; memberCount: number }) {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteWorkspace, { status: "idle" });
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === name.trim();
  return (
    <details className="card fold danger-zone">
      <summary>
        <h2>Delete workspace</h2>
      </summary>
      <form action={action} className="form">
        <div className="notice error">
          <b>This can&apos;t be undone.</b> Deleting {name} permanently removes its posts (scheduled, drafts and
          history), events, connected accounts, hashtag sets and invites
          {memberCount > 1
            ? `, and takes ${memberCount - 1} other ${memberCount === 2 ? "person" : "people"} out of it`
            : ""}
          . Anything already posted stays up on Instagram, LinkedIn and TikTok.
        </div>
        <label className="field">
          <span>
            Type <b>{name}</b> to confirm
          </span>
          <input
            name="confirm_name"
            type="text"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={name}
          />
        </label>
        {state.status === "error" && <p className="small danger-text">{state.message}</p>}
        <button type="submit" className="danger-solid" disabled={!matches || pending}>
          {pending ? "Deleting…" : "Delete this workspace forever"}
          <Trash2 aria-hidden="true" />
        </button>
      </form>
    </details>
  );
}
