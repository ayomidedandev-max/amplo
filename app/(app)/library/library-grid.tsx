"use client";

import { Check, Images, Play, Plus, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { EmptyState } from "@/components/shapes";
import { putWithProgress } from "@/lib/client/upload";
import { startUpload } from "../compose/actions";
import { removeFromLibrary, saveToLibrary, type LibraryUpload } from "./actions";

export type LibraryItem = {
  id: string;
  path: string;
  url: string;
  kind: "image" | "video";
  ratio: number;
  duration: number | null;
  addedAt: string;
  uses: number;
};

const MAX_PHOTOS = 10;
const fmtDuration = (s: number | null) => {
  if (!s) return "";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, "0")}`;
};

/** Reads a video's size and length in the browser before saving it. */
function videoMeta(file: File): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      resolve({ width: v.videoWidth, height: v.videoHeight, duration: v.duration });
      URL.revokeObjectURL(v.src);
    };
    v.onerror = () => resolve({ width: 0, height: 0, duration: 0 });
    v.src = URL.createObjectURL(file);
  });
}

export function LibraryGrid({ items, filter }: { items: LibraryItem[]; filter: "all" | "photos" | "videos" }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "info" | "error" | "success"; text: string } | null>(null);

  const shown = items.filter((i) =>
    filter === "photos" ? i.kind === "image" : filter === "videos" ? i.kind === "video" : true,
  );
  const picked = selected.map((id) => items.find((i) => i.id === id)).filter((x): x is LibraryItem => !!x);
  const pickedVideo = picked.some((i) => i.kind === "video");
  const removable = picked.filter((i) => i.uses === 0);

  // A post is either up to 10 photos or one video, so selection follows the same rule.
  const toggle = (it: LibraryItem) => {
    setMessage(null);
    setSelected((cur) => {
      if (cur.includes(it.id)) return cur.filter((x) => x !== it.id);
      if (it.kind === "video") return [it.id];
      const photos = cur.filter((x) => items.find((i) => i.id === x)?.kind === "image");
      if (photos.length >= MAX_PHOTOS) {
        setMessage({ tone: "info", text: `A post can have up to ${MAX_PHOTOS} photos.` });
        return cur;
      }
      return [...photos, it.id];
    });
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setMessage(null);
    const list = Array.from(files).slice(0, 20);
    const done: LibraryUpload[] = [];
    try {
      for (let n = 0; n < list.length; n++) {
        const f = list[n];
        const label = `Uploading ${n + 1} of ${list.length}`;
        setBusy(`${label}…`);
        const ticket = await startUpload(f.type, f.size);
        if (!ticket.ok) throw new Error(`${f.name}: ${ticket.message}`);
        await putWithProgress(ticket.signedUrl, f, (p) => setBusy(`${label}… ${p}%`));
        if (f.type.startsWith("video/"))
          done.push({ path: ticket.path, kind: "video", mime: f.type, ...(await videoMeta(f)) });
        else done.push({ path: ticket.path, kind: "image" });
      }
      setBusy("Saving to your Library…");
      const res = await saveToLibrary(done);
      if (!res.ok) throw new Error(res.message);
      setMessage({
        tone: "success",
        text: `Added ${res.saved} ${res.saved === 1 ? "item" : "items"} to your Library.`,
      });
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Upload failed." });
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
      router.refresh();
    }
  };

  const remove = async () => {
    if (!removable.length) return;
    const ok = window.confirm(
      `Delete ${removable.length} ${removable.length === 1 ? "item" : "items"} from the Library for good? This can't be undone.`,
    );
    if (!ok) return;
    setBusy("Deleting…");
    const res = await removeFromLibrary(removable.map((i) => i.path));
    setBusy(null);
    setSelected((cur) => cur.filter((id) => !removable.some((r) => r.id === id)));
    setMessage({
      tone: "success",
      text: `Deleted ${res.removed} ${res.removed === 1 ? "item" : "items"}.${res.kept ? ` ${res.kept} kept because a post still uses them.` : ""}`,
    });
    router.refresh();
  };

  const tabs: { key: typeof filter; label: string }[] = [
    { key: "all", label: `All ${items.length}` },
    { key: "photos", label: "Photos" },
    { key: "videos", label: "Videos" },
  ];

  return (
    <>
      <div className="library-bar">
        <nav className="segmented library-tabs" aria-label="Show">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={t.key === "all" ? "/library" : `/library?show=${t.key}`}
              className={filter === t.key ? "on" : ""}
              aria-current={filter === t.key ? "page" : undefined}
              scroll={false}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <label className={`button secondary${busy ? " disabled" : ""}`}>
          <Upload aria-hidden="true" /> Upload
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
            multiple
            hidden
            disabled={!!busy}
            onChange={(e) => void upload(e.target.files)}
          />
        </label>
      </div>

      {busy && (
        <p className="notice info" role="status">
          {busy}
        </p>
      )}
      {message && (
        <p className={`notice ${message.tone}`} role="status">
          {message.text}
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyState tone="sun">
          {items.length === 0 ? (
            <>
              <b>Your Library is ready for its first photo.</b> Photos and videos from your posts show up here, or
              upload some to have ready.
            </>
          ) : (
            <>No {filter} yet.</>
          )}
        </EmptyState>
      ) : (
        <ul className="library-grid" aria-label="Photos and videos">
          {shown.map((it) => {
            const on = selected.includes(it.id);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  className={`library-tile${on ? " on" : ""}`}
                  aria-pressed={on}
                  aria-label={`${it.kind === "video" ? "Video" : "Photo"}${it.uses ? `, used in ${it.uses} post${it.uses === 1 ? "" : "s"}` : ", not used yet"}`}
                  onClick={() => toggle(it)}
                >
                  {it.kind === "video" ? (
                    <video src={`${it.url}#t=0.5`} muted playsInline preload="metadata" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.url} alt="" loading="lazy" />
                  )}
                  {it.kind === "video" && (
                    <span className="library-video" aria-hidden="true">
                      <Play /> {fmtDuration(it.duration)}
                    </span>
                  )}
                  {it.uses > 0 && (
                    <span className="library-uses" aria-hidden="true">
                      {it.uses} {it.uses === 1 ? "post" : "posts"}
                    </span>
                  )}
                  <span className="library-check" aria-hidden="true">
                    {on && <Check />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {picked.length > 0 && (
        <div className="library-actions" role="region" aria-label="Selected">
          <button type="button" className="ghost small" onClick={() => setSelected([])} aria-label="Clear selection">
            <X aria-hidden="true" />
          </button>
          <span className="library-count">
            {picked.length} {pickedVideo ? "video" : picked.length === 1 ? "photo" : "photos"}
          </span>
          {removable.length > 0 && (
            <button type="button" className="ghost small" onClick={() => void remove()} disabled={!!busy}>
              <Trash2 aria-hidden="true" />
              <span className="btn-label">Delete</span>
            </button>
          )}
          <Link href={`/compose?media=${selected.join(",")}`} className="button">
            <Plus aria-hidden="true" /> Use in a post
          </Link>
        </div>
      )}
      <p className="small muted library-tip">
        <Images aria-hidden="true" /> Tap photos to pick them (up to {MAX_PHOTOS}), or one video, then &ldquo;Use in a
        post&rdquo;. Items a post still uses can&apos;t be deleted here.
      </p>
    </>
  );
}
