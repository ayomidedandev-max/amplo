"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { setNewPassword, type AuthState } from "@/app/login/password-actions";
import { PasswordField } from "@/components/password-field";

/** Set or change the signed-in person's password (after a reset link, or from Account). */
export function NewPasswordForm({ from, cancelHref }: { from: "reset" | "account"; cancelHref?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(setNewPassword, { status: "idle" });
  return (
    <form action={action} className="form">
      <input type="hidden" name="done" value={from} />
      <PasswordField
        newPassword
        label="New password"
        hint="At least 8 characters. A short sentence is easy to remember."
      />
      {state.status === "error" && <p className="notice error">{state.message}</p>}
      <div className="form-actions">
        <button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save password"}
          <Check aria-hidden="true" />
        </button>
        {cancelHref && (
          <Link href={cancelHref} className="button secondary">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
