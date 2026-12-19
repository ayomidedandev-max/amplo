"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

function ProceedButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="danger-solid" disabled={pending}>
      {pending ? "Working…" : label}
    </button>
  );
}

/**
 * A button that opens a pop-up explaining what will happen, with Proceed and Cancel.
 * Proceed submits `action` with the hidden `fields`.
 */
export function ConfirmDialog({
  trigger,
  triggerClassName = "danger small",
  triggerLabel,
  title,
  children,
  proceedLabel = "Proceed",
  action,
  fields,
}: {
  trigger: ReactNode;
  triggerClassName?: string;
  triggerLabel?: string;
  title: string;
  children: ReactNode;
  proceedLabel?: string;
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string | string[]>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button type="button" className={triggerClassName} aria-label={triggerLabel} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      <dialog
        ref={dialog}
        className="confirm-dialog"
        aria-labelledby="confirm-title"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false); // tap outside to cancel
        }}
      >
        {open && (
          <form action={action} className="confirm-body">
            {Object.entries(fields).flatMap(([k, v]) =>
              (Array.isArray(v) ? v : [v]).map((val, i) => (
                <input key={`${k}-${i}`} type="hidden" name={k} value={val} />
              )),
            )}
            <span className="confirm-icon" aria-hidden="true">
              <AlertTriangle />
            </span>
            <h2 id="confirm-title">{title}</h2>
            <div className="confirm-text">{children}</div>
            <div className="confirm-actions">
              <button type="button" className="secondary" onClick={() => setOpen(false)} autoFocus>
                Cancel
              </button>
              <ProceedButton label={proceedLabel} />
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
