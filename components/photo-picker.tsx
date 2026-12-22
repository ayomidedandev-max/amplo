"use client";

import { plainMessage } from "@/lib/plain-errors";
import { Camera, Trash2 } from "lucide-react";
import { useState } from "react";
import { putWithProgress } from "@/lib/client/upload";
import { removePhoto, savePhoto, startPhotoUpload } from "@/app/photo-actions";

/** Your profile photo: a round picture with a camera button. Used on Account and in onboarding. */
export function PhotoPicker({
  initialUrl,
  name,
  size = 72,
}: {
  initialUrl: string | null;
  name: string;
  size?: number;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy("Uploading… 0%");
    try {
      const ticket = await startPhotoUpload(file.type, file.size);
      if (!ticket.ok) throw new Error(ticket.message);
      await putWithProgress(ticket.signedUrl, file, (p) => setBusy(`Uploading… ${p}%`));
      setBusy("Saving…");
      const res = await savePhoto(ticket.path);
      if (!res.ok) throw new Error(res.message);
      setUrl(res.url);
    } catch (err) {
      setError(plainMessage(err, "The upload didn't finish. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="photo-picker">
      <label className="photo-drop" style={{ width: size, height: size }}>
        <span className="sr-only">{url ? "Change your photo" : "Add your photo"}</span>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="photo-initial" style={{ fontSize: Math.round(size * 0.38) }} aria-hidden="true">
            {(name || "?").charAt(0).toUpperCase()}
          </span>
        )}
        <span className="photo-cam" aria-hidden="true">
          <Camera />
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={!!busy}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </label>
      <div className="stack-sm" style={{ gap: 4, minWidth: 0 }}>
        <b className="small">{url ? "Your photo" : "Add a photo"}</b>
        <span className="small muted">So your team knows who&apos;s who.</span>
        {busy && <span className="small">{busy}</span>}
        {error && <span className="small danger-text">{error}</span>}
        {url && !busy && (
          <button
            type="button"
            className="ghost small logo-remove"
            onClick={async () => {
              await removePhoto();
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
