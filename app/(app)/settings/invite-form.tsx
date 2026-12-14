"use client";

import { APP_NAME } from "@/lib/brand";
import { Check, Copy, MessageCircle, Send } from "lucide-react";
import { useActionState, useState } from "react";
import { createInvite, type InviteState } from "./team-actions";

export function CopyLink({ link, compact }: { link: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="secondary small"
      onClick={async () => {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : compact ? "Copy link" : "Copy invite link"}
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

export function WhatsAppShare({ link, workspace }: { link: string; workspace: string }) {
  const text = `You're invited to join ${workspace} on ${APP_NAME}. Open this link to accept: ${link}`;
  return (
    <a
      className="button secondary small"
      href={`https://wa.me/?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noreferrer"
    >
      Share on WhatsApp
      <MessageCircle aria-hidden="true" />
    </a>
  );
}

export function InviteForm({ workspace }: { workspace: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(createInvite, { status: "idle" });
  return (
    <div className="stack-sm">
      <form action={action} className="invite-form">
        <label className="field" style={{ flex: "1 1 220px" }}>
          Email
          <input name="email" type="email" required placeholder="teammate@example.com" />
        </label>
        <label className="field" style={{ flex: "0 1 160px" }}>
          Role
          <select name="role" defaultValue="editor">
            <option value="editor">Editor</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button type="submit" disabled={pending} style={{ alignSelf: "flex-end" }}>
          {pending ? "Creating…" : "Create invite"}
          <Send aria-hidden="true" />
        </button>
      </form>
      <p className="hint">
        Editors can write, schedule and post. Admins can also connect accounts and manage the team.
      </p>
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      {state.status === "created" && (
        <div className="notice success stack-sm">
          <span>
            Invite ready for <b>{state.email}</b>. Send them this link. It works for 7 days and only for that email.
          </span>
          <code style={{ overflowWrap: "anywhere" }}>{state.link}</code>
          <div className="row-start">
            <CopyLink link={state.link} />
            <WhatsAppShare link={state.link} workspace={workspace} />
          </div>
        </div>
      )}
    </div>
  );
}
