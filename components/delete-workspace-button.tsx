"use client";

import { Trash2 } from "lucide-react";
import { deleteWorkspace } from "@/app/onboarding/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";

/** "Delete" for a workspace you admin: a pop-up spells out what's lost before anything happens. */
export function DeleteWorkspaceButton({
  orgId,
  name,
  current,
  big = false,
}: {
  orgId: string;
  name: string;
  current: boolean;
  big?: boolean;
}) {
  return (
    <ConfirmDialog
      trigger={
        <>
          {big ? "Delete this workspace" : <span className="btn-label">Delete</span>}
          <Trash2 aria-hidden="true" />
        </>
      }
      triggerClassName={big ? "danger" : "danger small icon-on-phone"}
      triggerLabel={`Delete ${name}`}
      title={`Delete ${name}?`}
      proceedLabel="Yes, delete it"
      action={deleteWorkspace}
      fields={{ org_id: orgId }}
    >
      <p>This can&apos;t be undone. Deleting it permanently removes, for everyone in it:</p>
      <ul>
        <li>All its posts: scheduled, drafts and history</li>
        <li>Its events, connected accounts and saved hashtags</li>
        <li>Its team and any pending invites</li>
        <li>Its photos, videos and Library</li>
      </ul>
      <p className="small muted">
        Anything already posted stays up on Instagram, LinkedIn and TikTok.
        {current ? " You'll move to your next workspace." : ""}
      </p>
    </ConfirmDialog>
  );
}
