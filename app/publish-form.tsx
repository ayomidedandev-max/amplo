"use client";

import { useActionState } from "react";
import { publishPost, type PublishState } from "./actions";
import type { InstagramAccount } from "@/lib/session";

export function PublishForm({ accounts }: { accounts: InstagramAccount[] }) {
  const [state, formAction, pending] = useActionState<PublishState, FormData>(publishPost, { status: "idle" });

  return (
    <form action={formAction} className="stack-form">
      <label>
        Post to
        <select name="account" defaultValue={accounts[0]?.id}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              @{a.username}
            </option>
          ))}
        </select>
      </label>

      <label>
        Image link <span className="hint">(optional — leave empty to use the Stack test image; must be a public JPEG)</span>
        <input name="imageUrl" type="url" placeholder="https://…/photo.jpg" />
      </label>

      <label>
        Caption
        <textarea name="caption" rows={4} defaultValue="Hello from Stack 👋 This post was published through our own app." />
      </label>

      <button type="submit" disabled={pending}>
        {pending ? "Publishing… (this can take up to a minute)" : "Publish to Instagram"}
      </button>

      {state.status === "success" && (
        <p className="notice success">
          Published! {state.permalink ? (
            <a href={state.permalink} target="_blank" rel="noreferrer">
              View the post on Instagram
            </a>
          ) : (
            <>Media ID: {state.mediaId}</>
          )}
        </p>
      )}
      {state.status === "error" && <p className="notice error">{state.message}</p>}
    </form>
  );
}
