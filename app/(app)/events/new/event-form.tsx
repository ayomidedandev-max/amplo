"use client";

import { accountHandle, accountKind } from "@/lib/platforms";
import { ArrowRight, ImagePlus, X } from "lucide-react";
import { useActionState, useState } from "react";
import { putWithProgress } from "@/lib/client/upload";
import { discardUpload, startUpload } from "../../compose/actions";
import { createEvent, type EventFormState } from "../actions";
import { EventFields } from "../event-fields";

type Flyer =
  { url: string; state: "uploading"; progress: number } | { url: string; state: "done"; path: string } | null;

export function NewEventForm({
  accounts,
  minDate,
}: {
  accounts: { id: string; username: string; platform: string }[];
  minDate: string;
}) {
  const [state, action, pending] = useActionState<EventFormState, FormData>(createEvent, { status: "idle" });
  const [flyer, setFlyer] = useState<Flyer>(null);
  const [flyerError, setFlyerError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    setFlyerError(null);
    if (!file) return;
    const url = URL.createObjectURL(file);
    setFlyer({ url, state: "uploading", progress: 0 });
    const ticket = await startUpload(file.type, file.size);
    if (!ticket.ok) {
      setFlyer(null);
      return setFlyerError(ticket.message);
    }
    try {
      await putWithProgress(ticket.signedUrl, file, (progress) => setFlyer({ url, state: "uploading", progress }));
      setFlyer({ url, state: "done", path: ticket.path });
    } catch (err) {
      setFlyer(null);
      setFlyerError(err instanceof Error ? err.message : "Upload failed.");
    }
  };
  const clear = () => {
    if (flyer?.state === "done") void discardUpload(flyer.path);
    setFlyer(null);
  };

  return (
    <form action={action} className="card stack" style={{ maxWidth: 620 }}>
      <EventFields minDate={minDate} />

      <div className="field">
        <span>
          Flyer <span className="hint">Shown whole, never cropped · added to every post except the recap</span>
        </span>
        {flyer ? (
          <div className="flyer-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={flyer.url} alt="Flyer preview" />
            {flyer.state === "uploading" && (
              <div className="flyer-bar" aria-label={`Uploading ${flyer.progress}%`}>
                <span style={{ width: `${flyer.progress}%` }} />
              </div>
            )}
            <button type="button" className="flyer-x" aria-label="Remove flyer" onClick={clear}>
              <X aria-hidden="true" />
            </button>
          </div>
        ) : (
          <label className="dropzone">
            <ImagePlus aria-hidden="true" />
            <span>Add the flyer</span>
            <span className="hint">JPG, PNG or WebP, up to 50 MB. You can skip this and add photos later.</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Choose the flyer"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>
        )}
        {flyerError && <p className="small danger-text">{flyerError}</p>}
        <input type="hidden" name="flyer" value={flyer?.state === "done" ? flyer.path : ""} />
      </div>

      <fieldset className="field">
        <legend>Post to</legend>
        {accounts.map((a) => (
          <label key={a.id} className="choice">
            <input type="checkbox" name="account_ids" value={a.id} defaultChecked />
            <span>
              {accountHandle(a.platform, a.username)} <span className="muted small">{accountKind(a.platform)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <p className="small muted">
        We&apos;ll plan an announcement, a one-week and a three-day countdown, a day-of reminder and a recap, with
        captions ready to edit. Nothing posts until you schedule it.
      </p>
      {state.status === "error" && (
        <p className="small danger-text" role="alert">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending || flyer?.state === "uploading"} style={{ justifySelf: "start" }}>
        {pending ? "Planning posts…" : flyer?.state === "uploading" ? "Uploading flyer…" : "Plan the campaign"}
        <ArrowRight aria-hidden="true" />
      </button>
    </form>
  );
}
