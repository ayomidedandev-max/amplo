"use client";

import { useActionState } from "react";
import { saveName, type NameState } from "./actions";

export function NameForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState<NameState, FormData>(saveName, { status: "idle" });
  return (
    <form action={action} className="row-start" style={{ gap: 8, alignItems: "flex-end" }}>
      <label className="field" style={{ flex: "1 1 200px" }}>
        Your name
        <span className="hint">What your team sees instead of your email</span>
        <input
          name="display_name"
          type="text"
          required
          maxLength={60}
          defaultValue={current}
          placeholder="e.g. Ayomide Daniel"
        />
      </label>
      <button type="submit" className="secondary" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {state.status === "saved" && (
        <p className="small" style={{ flexBasis: "100%", margin: 0 }}>
          Saved.
        </p>
      )}
      {state.status === "error" && (
        <p className="small danger-text" style={{ flexBasis: "100%", margin: 0 }}>
          {state.message}
        </p>
      )}
    </form>
  );
}
