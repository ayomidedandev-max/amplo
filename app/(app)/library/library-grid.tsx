"use client";

import { plainMessage } from "@/lib/plain-errors";
import { Check, Images, Play, Plus, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/shapes";
import { putWithProgress } from "@/lib/client/upload";
import { startUpload } from "../compose/actions";
import { deleteFromLibrary, saveToLibrary, type LibraryUpload } from "./actions";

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

type Filter = "all" | "photos" | "videos";

/** All / Photos / Videos: a pill that slides (with a little bounce) to the one you pick. */
function FilterTabs({ value, onChange, total }: { value: Filter; onChange: (f: Filter) => void; total: number }) {
  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: `All ${total}` },
    { key: "photos", label: "Photos" },
    { key: "videos", label: "Videos" },
  ];
  const wrap = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLButtonElement>(`[data-key="${value}"]`);
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
  }, [value, total]);
  return (
    <div className="pill-tabs" role="tablist" aria-label="Show" ref={wrap}>
      {pill && (
        <span
          className="pill-tabs-indicator"
          aria-hidden="true"
          style={{ transform: `translateX(${pill.x}px)`, width: pill.w }}
        />
      )}
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          data-key={t.key}
          aria-selected={value === t.key}
          className={value === t.key ? "on" : ""}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function LibraryGrid({
  items,
  filter: initialFilter,
  deleted = 0,
  failed = false,
}: {
  items: LibraryItem[];
  filter: Filter;
  deleted?: number;
  failed?: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const changeFilter = (f: Filter) => {
    setFilter(f);
    // Keep the address in step without reloading the page.
    window.history.replaceState(null, "", f === "all" ? "/library" : `/library?show=${f}`);
  };
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "info" | "error" | "success"; text: string } | null>(
    failed
      ? { tone: "error", text: "Those items couldn't be deleted just now. Please try again." }
      : deleted
        ? { tone: "success", text: `Deleted ${deleted} ${deleted === 1 ? "item" : "items"} from the Library.` }
        : null,
  );

  const shown = items.filter((i) =>
    filter === "photos" ? i.kind === "image" : filter === "videos" ? i.kind === "video" : true,
  );
  const picked = selected.map((id) => items.find((i) => i.id === id)).filter((x): x is LibraryItem => !!x);
  const pickedVideos = picked.filter((i) => i.kind === "video").length;
  const pickedPhotos = picked.length - pickedVideos;
  const usedCount = picked.filter((i) => i.uses > 0).length;
  // A post is up to 10 photos, or one video on its own.
  const usable =
    picked.length > 0 &&
    ((pickedVideos === 0 && pickedPhotos <= MAX_PHOTOS) || (pickedVideos === 1 && pickedPhotos === 0));
  const useHint =
    pickedVideos > 0 && picked.length > 1
      ? "Posts take one video on its own"
      : pickedPhotos > MAX_PHOTOS
        ? `Posts take up to ${MAX_PHOTOS} photos`
        : "";

  const toggle = (it: LibraryItem) => {
    setMessage(null);
    setSelected((cur) => (cur.includes(it.id) ? cur.filter((x) => x !== it.id) : [...cur, it.id]));
  };
  const allShownPicked = shown.length > 0 && shown.every((i) => selected.includes(i.id));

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
      setMessage({
        tone: "error",
        text: plainMessage(err, "The upload didn't finish. Check your connection and try again."),
      });
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
      router.refresh();
    }
  };

  return (
    <>
      <div className="library-bar">
        <FilterTabs value={filter} onChange={changeFilter} total={items.length} />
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
            {picked.length}
            <span className="library-count-word"> selected</span>
          </span>
          <button
            type="button"
            className="ghost small library-all"
            onClick={() =>
              setSelected(allShownPicked ? [] : Array.from(new Set([...selected, ...shown.map((i) => i.id)])))
            }
          >
            {allShownPicked ? "None" : "All"}
          </button>
          <ConfirmDialog
            trigger={<Trash2 aria-hidden="true" />}
            triggerClassName="ghost small library-delete"
            triggerLabel={`Delete ${picked.length} selected`}
            title={`Delete ${picked.length} ${picked.length === 1 ? "item" : "items"}?`}
            proceedLabel="Yes, delete"
            action={deleteFromLibrary}
            fields={{ path: picked.map((i) => i.path), show: filter }}
          >
            {usedCount === 0 ? (
              <p>
                {picked.length === 1 ? "It will be" : "They will be"} removed from your Library for good. This
                can&apos;t be undone.
              </p>
            ) : (
              <>
                <p>
                  {picked.length - usedCount > 0 &&
                    `${picked.length - usedCount} ${picked.length - usedCount === 1 ? "is" : "are"} removed for good. `}
                  {usedCount === 1
                    ? "1 is still in a post, so it leaves the Library but stays in that post."
                    : `${usedCount} are still in posts, so they leave the Library but stay in those posts.`}
                </p>
                <p className="small muted">Scheduled posts still go out with their photos and videos.</p>
              </>
            )}
          </ConfirmDialog>
          {usable ? (
            <Link href={`/compose?media=${selected.join(",")}`} className="button">
              <Plus aria-hidden="true" /> Use in a post
            </Link>
          ) : (
            <span className="library-hint">{useHint}</span>
          )}
        </div>
      )}
      <p className="small muted library-tip">
        <Images aria-hidden="true" /> Tap to select. Use up to {MAX_PHOTOS} photos, or one video, in a post, or delete
        as many as you like.
      </p>
    </>
  );
}
