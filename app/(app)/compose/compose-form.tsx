"use client";

import { PLATFORM_NAME, accountKind } from "@/lib/platforms";
import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { Clock, Eye, EyeOff, FilePen, ImagePlus, Plus, Send, X, Zap, Images } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { discardUpload, savePost, startUpload, type ComposeState } from "./actions";
import { CarouselPreview } from "./carousel-preview";
import { AccountAvatar } from "@/components/account-avatar";
import { putWithProgress } from "@/lib/client/upload";
import { PublishProgress } from "./publish-progress";
import { ScheduledDone } from "./scheduled-done";
import { TikTokPanel, type TikTokInitial } from "./tiktok-panel";
import { UsernameChips } from "./username-chips";
import { CaptionAI } from "./caption-ai";
import { HashtagPicker, type HashtagSet } from "./hashtag-picker";
import { PhotoGrid } from "./photo-grid";
import { PlatformSection } from "./platform-section";
import { SchedulePicker, type Favorites } from "./schedule-picker";

type Account = { id: string; username: string; platform: string; avatar_url?: string | null };
const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
const STORY_RATIO = 9 / 16;

type Video = {
  url: string;
  name: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  upload: Upload;
};

function fmtDuration(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}
const MIN_RATIO = 0.8; // Instagram's tallest allowed shape (4:5)
const MAX_RATIO = 1.91; // and widest (1.91:1)

const MAX_PHOTOS = 10;

type Photo = { id: string; url: string; name: string; size: number; ratio: number | null; upload: Upload };

/** What an existing scheduled post looks like when opened for editing. */
export type ComposeInitial = {
  postId: string;
  caption: string;
  accountIds: string[];
  scheduledLocal: string; // "YYYY-MM-DDTHH:mm" in the workspace zone
  photos: { id: string; url: string; ratio: number }[];
  collaborators?: string[];
  tiktokSettings?: TikTokInitial;
  userTags?: string[];
  alsoStory?: boolean;
  video?: { id: string; url: string; width: number; height: number; duration: number } | null;
  format?: "feed" | "reel" | "story";
  eventId?: string | null;
  isDraft?: boolean;
};
/** Photos or a video picked in the Library ("Use in a post"). */
export type LibraryPick = {
  photos: { id: string; url: string; ratio: number }[];
  video: { id: string; url: string; width: number; height: number; duration: number } | null;
};
type Upload =
  | { state: "idle" }
  | { state: "uploading"; progress: number }
  | { state: "done"; path: string }
  | { state: "error"; message: string };

/** Sends the file straight to storage with a progress callback. */
export function ComposeForm({
  accounts,
  timeZone,
  minLocal,
  favorites,
  initial,
  plannedLocal,
  fromLibrary,
  eventId: newEventId = null,
  knownHandles = [],
  hashtagSets = [],
  frequentTags = [],
  aiCaptions = false,
}: {
  hashtagSets?: HashtagSet[];
  frequentTags?: string[];
  /** AI captions switched on (ANTHROPIC_API_KEY set). Off: the button still shows and says "coming soon". */
  aiCaptions?: boolean;
  initial?: ComposeInitial;
  /** Opened from the calendar: start in "Schedule" on this day ("YYYY-MM-DDTHH:mm"). */
  plannedLocal?: string;
  fromLibrary?: LibraryPick;
  /** Opened from an event's "Add a post": the new post is linked to that event. */
  eventId?: string | null;
  /** Instagram usernames this workspace has tagged or collaborated with before. */
  knownHandles?: string[];
  accounts: Account[];
  timeZone: string;
  minLocal: string;
  favorites: Favorites;
}) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(savePost, { status: "idle" });
  const [selected, setSelected] = useState<string[]>(initial?.accountIds ?? accounts.slice(0, 1).map((a) => a.id));
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [tags, setTags] = useState<string[]>([]);
  const [photos, setPhotos] = useState<Photo[]>(
    () =>
      initial?.photos.map((p, i) => ({
        id: p.id,
        url: p.url,
        name: `Photo ${i + 1}`,
        size: 0,
        ratio: p.ratio,
        upload: { state: "done", path: `existing:${p.id}` },
      })) ??
      fromLibrary?.photos.map((p, i) => ({
        id: `lib-${p.id}`,
        url: p.url,
        name: `Photo ${i + 1}`,
        size: 0,
        ratio: p.ratio,
        upload: { state: "done", path: `library:${p.id}` },
      })) ??
      [],
  );
  const [pickError, setPickError] = useState<string | null>(null);
  const [video, setVideo] = useState<Video | null>(() =>
    initial?.video
      ? {
          url: initial.video.url,
          name: "Video",
          size: 0,
          duration: Number(initial.video.duration) || 0,
          width: initial.video.width,
          height: initial.video.height,
          upload: { state: "done", path: `existing:${initial.video.id}` },
        }
      : fromLibrary?.video
        ? {
            url: fromLibrary.video.url,
            name: "Video",
            size: 0,
            duration: fromLibrary.video.duration,
            width: fromLibrary.video.width,
            height: fromLibrary.video.height,
            upload: { state: "done", path: `library:${fromLibrary.video.id}` },
          }
        : null,
  );
  const [format, setFormat] = useState<"feed" | "reel" | "story">(initial?.format ?? "feed");
  const isStory = format === "story";
  const [fit, setFit] = useState<"crop" | "fit">("crop");
  const [slide, setSlide] = useState(0);
  const [when, setWhen] = useState<"now" | "later">(initial || plannedLocal ? "later" : "now");
  const [intent, setIntent] = useState<"post" | "draft">("post");
  const [showPreview, setShowPreview] = useState(false);

  const fullCaption = useMemo(() => [caption.trim(), tags.join(" ")].filter(Boolean).join("\n\n"), [caption, tags]);
  const first = photos[0];
  // The first photo sets the shape for the whole post (Instagram crops carousels to it).
  const outOfRange = isStory
    ? !!first?.ratio && Math.abs(first.ratio - STORY_RATIO) / STORY_RATIO > 0.01
    : !!first?.ratio && (first.ratio < MIN_RATIO || first.ratio > MAX_RATIO);
  const previewRatio = isStory
    ? STORY_RATIO
    : first?.ratio
      ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, first.ratio))
      : 0.8;
  const uploading = photos.some((p) => p.upload.state === "uploading") || video?.upload.state === "uploading";
  const needsPhoto = accounts.some((a) => ["instagram", "tiktok"].includes(a.platform) && selected.includes(a.id));
  const hasMedia = photos.length > 0 || !!video;
  const allUploaded =
    (hasMedia || !needsPhoto) &&
    photos.every((p) => p.upload.state === "done") &&
    (!video || video.upload.state === "done");
  const storyTooMany = false; // several photos = several Story frames
  const [collaborators, setCollaborators] = useState<string[]>(initial?.collaborators ?? []);
  const [peopleTags, setPeopleTags] = useState<string[]>(initial?.userTags ?? []);
  const [alsoStory, setAlsoStory] = useState<boolean>(initial?.alsoStory ?? false);
  const toInstagram = accounts.some((a) => a.platform === "instagram" && selected.includes(a.id));
  const tiktokAccount = accounts.find((a) => a.platform === "tiktok" && selected.includes(a.id))?.id;
  const storyTooLong = isStory && !!video && video.duration > 60;
  const current = photos[Math.min(slide, Math.max(0, photos.length - 1))];

  const update = (id: string, patch: Partial<Photo>) =>
    setPhotos((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const uploadOne = async (photo: Photo, f: File) => {
    const ticket = await startUpload(f.type, f.size);
    if (!ticket.ok) return update(photo.id, { upload: { state: "error", message: ticket.message } });
    try {
      await putWithProgress(ticket.signedUrl, f, (progress) =>
        update(photo.id, { upload: { state: "uploading", progress } }),
      );
      update(photo.id, { upload: { state: "done", path: ticket.path } });
    } catch (err) {
      update(photo.id, { upload: { state: "error", message: err instanceof Error ? err.message : "Upload failed." } });
    }
  };

  const addVideo = async (f: File) => {
    if (f.size > MAX_BYTES) return setPickError(`${f.name} is over 50 MB. Export it smaller (1080p is plenty).`);
    const url = URL.createObjectURL(f);
    const meta = await new Promise<{ duration: number; width: number; height: number }>((resolve) => {
      const el = document.createElement("video");
      el.preload = "metadata";
      el.onloadedmetadata = () => resolve({ duration: el.duration, width: el.videoWidth, height: el.videoHeight });
      el.onerror = () => resolve({ duration: 0, width: 0, height: 0 });
      el.src = url;
    });
    if (meta.duration && meta.duration < 3) {
      URL.revokeObjectURL(url);
      return setPickError("That video is shorter than 3 seconds. Instagram needs at least 3.");
    }
    if (meta.duration > 900) {
      URL.revokeObjectURL(url);
      return setPickError("That video is longer than 15 minutes, Instagram's limit for Reels.");
    }
    const v: Video = { url, name: f.name, size: f.size, ...meta, upload: { state: "uploading", progress: 0 } };
    setVideo(v);
    setFormat((fm) => (fm === "story" ? "story" : "reel"));
    const ticket = await startUpload(f.type, f.size);
    if (!ticket.ok) return setVideo((x) => x && { ...x, upload: { state: "error", message: ticket.message } });
    try {
      await putWithProgress(ticket.signedUrl, f, (progress) =>
        setVideo((x) => x && { ...x, upload: { state: "uploading", progress } }),
      );
      setVideo((x) => x && { ...x, upload: { state: "done", path: ticket.path } });
    } catch (err) {
      setVideo(
        (x) =>
          x && { ...x, upload: { state: "error", message: err instanceof Error ? err.message : "Upload failed." } },
      );
    }
  };

  const removeVideo = () => {
    if (!video) return;
    if (video.url.startsWith("blob:")) URL.revokeObjectURL(video.url);
    if (video.upload.state === "done" && !/^(existing|library):/.test(video.upload.path))
      void discardUpload(video.upload.path);
    setVideo(null);
    setFormat((fm) => (fm === "story" ? "story" : "feed"));
  };

  const addPhotos = (files: FileList | null) => {
    setPickError(null);
    if (!files || files.length === 0) return;
    const videos = Array.from(files).filter((f) => VIDEO_TYPES.includes(f.type));
    if (videos.length > 0) {
      if (photos.length > 0 || files.length > 1 || video)
        return setPickError("A post can have photos or one video, not both. Choose the video on its own.");
      return void addVideo(videos[0]);
    }
    if (video) return setPickError("This post already has a video. Remove it to use photos instead.");
    const room = MAX_PHOTOS - photos.length;
    const chosen = Array.from(files);
    if (chosen.length > room)
      setPickError(`Instagram allows up to ${MAX_PHOTOS} photos per post, so only the first ${room} were added.`);
    const added: { photo: Photo; file: File }[] = [];
    for (const f of chosen.slice(0, Math.max(0, room))) {
      if (!ACCEPTED.includes(f.type)) {
        setPickError(`${f.name}: use a JPG, PNG or WebP photo, or an MP4 or MOV video.`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        setPickError(`${f.name} is over 50 MB. Choose a smaller photo.`);
        continue;
      }
      const url = URL.createObjectURL(f);
      const photo: Photo = {
        id: crypto.randomUUID(),
        url,
        name: f.name,
        size: f.size,
        ratio: null,
        upload: { state: "uploading", progress: 0 },
      };
      const img = new Image();
      img.onload = () => update(photo.id, { ratio: img.naturalWidth / img.naturalHeight });
      img.src = url;
      added.push({ photo, file: f });
    }
    setPhotos((list) => [...list, ...added.map((a) => a.photo)]);
    for (const a of added) void uploadOne(a.photo, a.file);
  };

  const removePhoto = (photo: Photo) => {
    setPhotos((list) => list.filter((p) => p.id !== photo.id));
    setSlide(0);
    if (photo.url.startsWith("blob:")) URL.revokeObjectURL(photo.url);
    // Only brand-new uploads are thrown away; existing photos are handled when you save.
    if (photo.upload.state === "done" && !/^(existing|library):/.test(photo.upload.path))
      void discardUpload(photo.upload.path);
  };
  const over = fullCaption.length > 2200;
  const previewAccount = accounts.find((a) => selected.includes(a.id)) ?? accounts[0];

  if (state.status === "publishing") {
    return <PublishProgress steps={state.steps} postIds={state.postIds} note={state.storyNote} />;
  }
  if (state.status === "scheduled") {
    return (
      <ScheduledDone
        title={state.edited && !initial?.isDraft ? "Changes saved" : "You're all set"}
        message={
          <>
            {APP_NAME} will post it on <b>{state.when}</b> ({timeZone} time). One less thing on your plate.
          </>
        }
        extra={
          <>
            {state.storyNote && <p className="notice info">{state.storyNote}</p>}
            {state.adjusted === "crop" && (
              <p className="hint">The photo was cropped to fit Instagram&apos;s shape rules.</p>
            )}
            {state.adjusted === "fit" && (
              <p className="hint">The whole photo was kept, with blurred edges to fit Instagram.</p>
            )}
          </>
        }
        backHref={(initial?.eventId ?? newEventId) ? `/events/${initial?.eventId ?? newEventId}` : "/home"}
        backLabel={(initial?.eventId ?? newEventId) ? "Back to the event" : "Back to Home"}
      />
    );
  }
  if (state.status === "published") {
    const allOk = state.results.every((r) => r.ok);
    return (
      <div className="page">
        <section className="card stack" style={{ maxWidth: 560 }}>
          <h1>{allOk ? "Published" : "Some posts didn't go out"}</h1>
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
            {state.results.map((r) => (
              <li key={r.username}>
                {r.username}:{" "}
                {r.ok ? (
                  r.processing ? (
                    "Processing. It usually finishes within a few minutes; you'll get a notification."
                  ) : r.permalink ? (
                    <a href={r.permalink} target="_blank" rel="noreferrer">
                      view post
                    </a>
                  ) : (
                    "published"
                  )
                ) : (
                  <span style={{ color: "var(--bad)" }}>{r.error}</span>
                )}
              </li>
            ))}
          </ul>
          {state.storyNote && <p className="notice info">{state.storyNote}</p>}
          {state.adjusted === "crop" && (
            <p className="hint">The photo was cropped to fit Instagram&apos;s shape rules.</p>
          )}
          {state.adjusted === "fit" && (
            <p className="hint">The whole photo was kept, with blurred edges to fit Instagram.</p>
          )}
          <div className="row-start">
            <a href="/compose" className="button">
              <Plus aria-hidden="true" />
              Write another post
            </a>
            {initial?.eventId ? (
              <Link href={`/events/${initial.eventId}`} className="button secondary">
                Back to the event
              </Link>
            ) : (
              <Link href="/home" className="button secondary">
                Back to Home
              </Link>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <form action={action} className="page compose-page">
      <div className="page-head">
        <h1>{initial ? (initial.isDraft ? "Edit draft" : "Edit scheduled post") : "New post"}</h1>
        <Link
          href={(initial?.eventId ?? newEventId) ? `/events/${initial?.eventId ?? newEventId}` : "/home"}
          className="button ghost desktop-only"
        >
          Cancel
        </Link>
      </div>

      {initial && <input type="hidden" name="edit_post_id" value={initial.postId} />}
      {!initial && newEventId && <input type="hidden" name="event_id" value={newEventId} />}
      <div className="compose-grid">
        <section className="card form">
          <fieldset className="account-picker">
            <legend>Post to</legend>
            {accounts.map((a) => (
              <label key={a.id} className="choice">
                <input
                  type="checkbox"
                  name="accounts"
                  value={a.id}
                  checked={selected.includes(a.id)}
                  onChange={(e) => setSelected((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))}
                />
                <AccountAvatar platform={a.platform} username={a.username} avatarUrl={a.avatar_url} size={34} />
                <span>
                  {a.platform === "instagram" ? `@${a.username}` : a.username}
                  <span className="hint" style={{ display: "block", lineHeight: 1.2 }}>
                    {accountKind(a.platform)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="field">
            <span className="row">
              {video ? "Video" : "Photos or video"}
              <span className="hint">
                {video
                  ? video.duration
                    ? fmtDuration(video.duration)
                    : ""
                  : photos.length > 0
                    ? `${photos.length} of ${MAX_PHOTOS}`
                    : `Up to ${MAX_PHOTOS} photos, or 1 video`}
              </span>
            </span>
            {!video && photos.length === 0 && !initial && (
              <Link href="/library" className="small library-link">
                <Images aria-hidden="true" /> Pick from your Library
              </Link>
            )}
            {video ? (
              <div className="video-tile">
                <video src={video.url} muted playsInline controls preload="metadata" />
                {video.upload.state === "uploading" && (
                  <div className="flyer-bar" aria-label={`Uploading ${video.upload.progress}%`}>
                    <span style={{ width: `${video.upload.progress}%` }} />
                  </div>
                )}
                <button type="button" className="flyer-x" aria-label="Remove video" onClick={removeVideo}>
                  <X aria-hidden="true" />
                </button>
                {video.upload.state === "error" && <p className="notice error">{video.upload.message}</p>}
              </div>
            ) : photos.length === 0 ? (
              <label className="dropzone">
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                  aria-label="Choose photos or a video"
                  onChange={(e) => {
                    addPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <ImagePlus aria-hidden="true" />
                <b style={{ color: "var(--text)" }}>Choose photos or a video</b>
                <span>From your computer, or your gallery or camera on a phone</span>
                <span className="hint">Photos: JPG, PNG or WebP · Video: MP4 or MOV · up to 50 MB each</span>
              </label>
            ) : (
              <PhotoGrid
                photos={photos}
                onReorder={setPhotos}
                onRemove={removePhoto}
                onSelect={(i) => {
                  setSlide(i);
                  setShowPreview(true);
                }}
                addTile={
                  photos.length < MAX_PHOTOS ? (
                    <label className="photo-tile add">
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        aria-label="Add more photos"
                        onChange={(e) => {
                          addPhotos(e.target.files);
                          e.target.value = "";
                        }}
                      />
                      <Plus aria-hidden="true" />
                      <span>Add</span>
                    </label>
                  ) : null
                }
              />
            )}
            {photos.map((p) =>
              p.upload.state === "done" ? (
                <input key={p.id} type="hidden" name="upload_path" value={p.upload.path} />
              ) : null,
            )}
            {video?.upload.state === "done" && (
              <>
                <input type="hidden" name="video_path" value={video.upload.path} />
                <input
                  type="hidden"
                  name="video_meta"
                  value={JSON.stringify({ duration: video.duration, width: video.width, height: video.height })}
                />
              </>
            )}
            {photos.some((p) => p.upload.state === "error") && (
              <p className="notice error">Some photos didn&apos;t upload. Remove them with the ✕ and try again.</p>
            )}
            {pickError && <p className="notice error">{pickError}</p>}
            {photos.length > 1 && (
              <p className="hint">
                The first photo is the cover, and the others take its shape (Instagram&apos;s rule).
              </p>
            )}
            {outOfRange && (
              <fieldset className="radio-row fit-choice">
                <legend>
                  {isStory
                    ? "Stories are tall (9:16) and this photo isn't. How should it fit?"
                    : `${photos.length > 1 ? "The first photo" : "This photo"} is ${
                        first!.ratio! < MIN_RATIO ? "taller" : "wider"
                      } than Instagram allows. How should it fit?`}
                </legend>
                <label className="choice">
                  <input
                    type="radio"
                    name="fit"
                    value="crop"
                    checked={fit === "crop"}
                    onChange={() => setFit("crop")}
                  />
                  Crop to fit
                </label>
                <label className="choice">
                  <input type="radio" name="fit" value="fit" checked={fit === "fit"} onChange={() => setFit("fit")} />
                  Keep whole photo
                </label>
              </fieldset>
            )}
            {photos.length > 1 && !outOfRange && <input type="hidden" name="fit" value={fit} />}
            {photos.length > 1 && !outOfRange && (
              <fieldset className="radio-row fit-choice">
                <legend>If another photo is a different shape:</legend>
                <label className="choice">
                  <input type="radio" name="fit_ui" checked={fit === "crop"} onChange={() => setFit("crop")} />
                  Crop it
                </label>
                <label className="choice">
                  <input type="radio" name="fit_ui" checked={fit === "fit"} onChange={() => setFit("fit")} />
                  Keep it whole
                </label>
              </fieldset>
            )}
          </div>

          <div className="field">
            <label htmlFor="caption" className="row">
              Caption
              <span className={`counter${over ? " over" : ""}`}>{fullCaption.length} / 2,200</span>
            </label>
            <div className="caption-box">
              <textarea
                id="caption"
                name="caption"
                rows={6}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="What do you want to say?"
              />
              <CaptionAI
                enabled={aiCaptions}
                current={caption}
                platforms={accounts.filter((a) => selected.includes(a.id)).map((a) => a.platform)}
                imageUrl={photos[0]?.url ?? null}
                onCaption={setCaption}
              />
            </div>
          </div>

          <HashtagPicker tags={tags} setTags={setTags} initialSets={hashtagSets} frequent={frequentTags} />

          <input
            type="hidden"
            name="format"
            value={video ? (toInstagram && isStory ? "story" : "reel") : toInstagram && isStory ? "story" : "feed"}
          />
          {toInstagram && (
            <PlatformSection
              platform="instagram"
              title="Instagram settings"
              summary={[
                isStory ? "Story" : video ? "Reel" : photos.length > 1 ? "Carousel" : "Feed post",
                collaborators.length
                  ? `${collaborators.length} collaborator${collaborators.length > 1 ? "s" : ""}`
                  : "",
                peopleTags.length ? `${peopleTags.length} tagged` : "",
                alsoStory && !isStory ? "also to Story" : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              {(hasMedia || isStory) && (
                <fieldset className="ig-where">
                  <legend>Where should it go on Instagram?</legend>
                  <label className={`ig-where-option${!isStory ? " picked" : ""}`}>
                    <input
                      type="radio"
                      name="format_ui"
                      checked={!isStory}
                      onChange={() => setFormat(video ? "reel" : "feed")}
                    />
                    <span>
                      <b>Your profile and feed</b>
                      <span className="hint">
                        {video
                          ? "Posted as a Reel. It stays on your profile."
                          : photos.length > 1
                            ? `Posted as one carousel people swipe through (${photos.length} photos). It stays on your profile.`
                            : "Posted as a normal photo post. It stays on your profile."}
                      </span>
                    </span>
                  </label>
                  {!isStory && (
                    <label className="check-row ig-where-extra">
                      <input
                        type="checkbox"
                        name="also_story"
                        value="1"
                        checked={alsoStory}
                        onChange={(e) => setAlsoStory(e.target.checked)}
                      />
                      <span>
                        <b>Share a copy to my Story too</b>
                        <span className="hint" style={{ display: "block" }}>
                          {video
                            ? "The same video also goes to your Story (if it's 60 seconds or shorter)."
                            : photos.length > 1
                              ? "The first photo also goes to your Story, made tall to fit."
                              : "The photo also goes to your Story, made tall to fit."}
                        </span>
                      </span>
                    </label>
                  )}
                  <label className={`ig-where-option${isStory ? " picked" : ""}`}>
                    <input type="radio" name="format_ui" checked={isStory} onChange={() => setFormat("story")} />
                    <span>
                      <b>Story only</b>
                      <span className="hint">
                        Disappears after 24 hours and doesn&apos;t appear on your profile.
                        {photos.length > 1 ? " Each photo becomes its own Story frame, in order." : ""}
                      </span>
                    </span>
                  </label>
                </fieldset>
              )}

              {isStory && (
                <p className="hint" style={{ marginTop: -8 }}>
                  Stories don&apos;t show a caption, and stickers, music and links can&apos;t be added from other apps.
                  LinkedIn has no Stories, so it gets a normal post.
                </p>
              )}
              {video && !isStory && (
                <p className="hint" style={{ marginTop: -8 }}>
                  Reels look best tall (9:16). Instagram takes a few minutes to process videos, so it may go live a
                  little after you post. You&apos;ll get a notification.
                </p>
              )}

              {!isStory && (
                <UsernameChips
                  label="Collaborators"
                  hint="Up to 3 people or brands who co-own the post. It shows on their profile too, once they accept the invite in Instagram."
                  name="collaborators"
                  max={3}
                  value={collaborators}
                  onChange={setCollaborators}
                  suggestions={knownHandles}
                />
              )}
              <UsernameChips
                label="Tag people"
                hint={
                  video
                    ? "They're tagged on the video and get a notification."
                    : "They're tagged on the first photo and get a notification. To mention someone in the text instead, type @username in the caption."
                }
                name="user_tags"
                max={20}
                value={peopleTags}
                onChange={setPeopleTags}
                suggestions={knownHandles}
              />
            </PlatformSection>
          )}
          {tiktokAccount && (
            <PlatformSection platform="tiktok" title="TikTok settings" summary="Choose who can see it" defaultOpen>
              <TikTokPanel
                accountId={tiktokAccount}
                hasVideo={!!video}
                hasPhotos={photos.length > 0}
                videoSeconds={video?.duration ?? 0}
                initial={initial?.tiktokSettings ?? null}
              />
            </PlatformSection>
          )}
          {toInstagram && storyTooMany && (
            <p className="notice error">A Story is one photo. Remove the extra photos or post a carousel.</p>
          )}
          {toInstagram && storyTooLong && (
            <p className="notice error">Stories can be up to 60 seconds. Trim the video or post it as a Reel.</p>
          )}

          <fieldset className="radio-row">
            <legend>When</legend>
            <label className="choice">
              <input type="radio" name="when" value="now" checked={when === "now"} onChange={() => setWhen("now")} />
              Post now
              <Zap aria-hidden="true" />
            </label>
            <label className="choice">
              <input
                type="radio"
                name="when"
                value="later"
                checked={when === "later"}
                onChange={() => setWhen("later")}
              />
              Schedule
              <Clock aria-hidden="true" />
            </label>
          </fieldset>
          {when === "later" && (
            <SchedulePicker
              nowLocal={minLocal}
              timeZone={timeZone}
              favorites={favorites}
              initialLocal={initial?.scheduledLocal ?? plannedLocal}
            />
          )}

          {state.status === "error" && <p className="notice error">{state.message}</p>}
        </section>

        <section className={`card preview-card${showPreview ? " open" : ""}`} aria-label="Preview">
          <div className="card-head">
            <h2>Preview</h2>
            <span className="pill">{PLATFORM_NAME[previewAccount?.platform ?? "instagram"]}</span>
          </div>
          <div className="ig">
            <div className="ig-head">
              <span className="avatar" aria-hidden="true">
                {previewAccount?.username.charAt(0)}
              </span>
              {previewAccount?.username}
            </div>
            {video ? (
              <div
                className="video-preview"
                style={{
                  aspectRatio: isStory
                    ? "9 / 16"
                    : video.width && video.height
                      ? `${video.width} / ${video.height}`
                      : "9 / 16",
                }}
              >
                <video src={video.url} muted playsInline loop autoPlay controls />
              </div>
            ) : photos.length > 0 ? (
              <CarouselPreview photos={photos} ratio={previewRatio} fit={fit} index={slide} onIndexChange={setSlide} />
            ) : (
              <div className="ig-empty">Your photos or video appear here</div>
            )}
            {photos.length > 1 && (
              <div className="ig-dots" aria-hidden="true">
                {photos.map((p) => (
                  <span key={p.id} className={p === current ? "on" : ""} />
                ))}
              </div>
            )}
            <p className="ig-caption">
              {fullCaption ? (
                <>
                  <b>{previewAccount?.username}</b> {fullCaption}
                </>
              ) : (
                <span className="muted">Your caption appears here.</span>
              )}
            </p>
          </div>
        </section>
      </div>

      <div className="action-bar sticky">
        <button type="button" className="secondary mobile-preview-toggle" onClick={() => setShowPreview((v) => !v)}>
          {showPreview ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          {showPreview ? "Hide preview" : "Preview"}
        </button>
        <button
          type="submit"
          name="intent"
          value="draft"
          className="secondary icon-on-phone"
          formNoValidate
          aria-label="Save draft"
          disabled={pending || uploading || !allUploaded || over}
          onClick={() => setIntent("draft")}
        >
          <FilePen aria-hidden="true" />
          <span className="btn-label">{pending && intent === "draft" ? "Saving…" : "Save draft"}</span>
        </button>
        <button
          type="submit"
          className="grow"
          onClick={() => setIntent("post")}
          disabled={
            pending || uploading || !allUploaded || over || selected.length === 0 || storyTooMany || storyTooLong
          }
        >
          {uploading
            ? video
              ? "Uploading video…"
              : "Uploading photos…"
            : pending && intent === "draft"
              ? "Saving draft…"
              : pending
                ? when === "now"
                  ? "Publishing… (up to a minute)"
                  : initial
                    ? "Saving…"
                    : "Scheduling…"
                : when === "now"
                  ? "Post now"
                  : initial && !initial.isDraft
                    ? "Save changes"
                    : "Schedule post"}
          {when === "now" ? <Send aria-hidden="true" /> : <Clock aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
