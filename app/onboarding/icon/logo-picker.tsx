"use client";

import { plainMessage } from "@/lib/plain-errors";
import { ImagePlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { putWithProgress } from "@/lib/client/upload";
import { startUpload } from "@/app/(app)/compose/actions";
import { removeLogo, saveLogo } from "../actions";

/** Upload or replace the workspace icon. Used in onboarding and Settings. */
export function LogoPicker({
  initialUrl,
  initial,
  centered = false,
}: {
  initialUrl: string | null;
  initial: string;
  /** Onboarding: picture box in the middle, text underneath. Settings keeps it beside the text. */
  centered?: boolean;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy("Uploading… 0%");
    try {
      const ticket = await startUpload(file.type, file.size);
      if (!ticket.ok) throw new Error(ticket.message);
      await putWithProgress(ticket.signedUrl, file, (p) => setBusy(`Uploading… ${p}%`));
      setBusy("Saving…");
      const res = await saveLogo(ticket.path);
      if (!res.ok) throw new Error(res.message);
      setUrl(res.url);
    } catch (err) {
      setError(plainMessage(err, "The upload didn't finish. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={centered ? "logo-picker centered" : "logo-picker"}>
      <label className="logo-drop" aria-label={url ? "Change workspace icon" : "Upload workspace icon"}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Workspace icon" />
        ) : (
          <span className="stack-sm" style={{ justifyItems: "center", gap: 4 }}>
            <ImagePlus aria-hidden="true" />
            <span className="small">Add picture</span>
          </span>
        )}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void pick(e.target.files?.[0])} />
      </label>
      <div className="stack-sm logo-picker-text">
        <p className="small muted" style={{ margin: 0 }}>
          A square logo works best. We&apos;ll crop it to a square.
          {!url && ` Until then we show the letter “${initial}”.`}
        </p>
        {busy && <p className="small">{busy}</p>}
        {error && <p className="small danger-text">{error}</p>}
        {url && !busy && (
          <button
            type="button"
            className="ghost small logo-remove"
            onClick={async () => {
              await removeLogo();
              setUrl(null);
            }}
          >
            Remove <Trash2 aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
