"use client";

import { Globe, Heart, MessageCircle, Music2, Repeat2, Send, Share2, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { CarouselPreview, type PreviewPhoto } from "./carousel-preview";

type Media = { kind: "video"; url: string } | { kind: "photos"; photos: PreviewPhoto[] } | null;
/** Which photo is showing. Shared with the thumbnails, so tapping one slides every preview to it. */
type Slide = { index: number; onIndexChange: (i: number) => void };

function MediaBox({
  media,
  ratio,
  fit,
  tall,
  slide,
}: {
  media: Media;
  ratio: number;
  fit: "fit" | "crop";
  tall?: boolean;
  slide: Slide;
}) {
  if (!media) return <div className="pv-empty">Your photos or video appear here</div>;
  if (media.kind === "video")
    return (
      <div className="pv-media" style={{ aspectRatio: tall ? "9 / 16" : ratio }}>
        <video src={media.url} muted playsInline loop autoPlay />
      </div>
    );
  return <CarouselPreview photos={media.photos} ratio={tall ? 9 / 16 : ratio} fit={tall ? "crop" : fit} {...slide} />;
}

/** These two show several photos side by side as a grid, so say so: swiping is only for checking them here. */
function GridNote({ media, platform }: { media: Media; platform: string }) {
  if (media?.kind !== "photos" || media.photos.length < 2) return null;
  return <p className="pv-note">Swipe to check each photo. {platform} shows them together as a grid.</p>;
}

function Avatar({ name, url }: { name: string; url?: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="pv-avatar" src={url} alt="" />
  ) : (
    <span className="pv-avatar">{name.charAt(0).toUpperCase()}</span>
  );
}

export function LinkedInPreview(p: {
  name: string;
  avatar?: string | null;
  caption: string;
  media: Media;
  ratio: number;
  fit: "fit" | "crop";
  slide: Slide;
}) {
  const [more, setMore] = useState(false);
  return (
    <div className="pv pv-li">
      <div className="pv-head">
        <Avatar name={p.name} url={p.avatar} />
        <span>
          <b>{p.name}</b>
          <span className="pv-sub">
            Now · <Globe aria-hidden="true" />
          </span>
        </span>
      </div>
      {p.caption ? (
        <p className={`pv-text${more ? "" : " clamp"}`}>
          {p.caption}
          {!more && p.caption.length > 180 && (
            <button type="button" className="pv-more" onClick={() => setMore(true)}>
              …see more
            </button>
          )}
        </p>
      ) : (
        <p className="pv-text muted">Your caption appears here.</p>
      )}
      <MediaBox media={p.media} ratio={p.ratio} fit={p.fit} slide={p.slide} />
      <GridNote media={p.media} platform="LinkedIn" />
      <div className="pv-actions">
        <span>
          <ThumbsUp aria-hidden="true" /> Like
        </span>
        <span>
          <MessageCircle aria-hidden="true" /> Comment
        </span>
        <span>
          <Repeat2 aria-hidden="true" /> Repost
        </span>
        <span>
          <Send aria-hidden="true" /> Send
        </span>
      </div>
    </div>
  );
}

export function FacebookPreview(p: {
  name: string;
  avatar?: string | null;
  caption: string;
  media: Media;
  ratio: number;
  fit: "fit" | "crop";
  slide: Slide;
}) {
  return (
    <div className="pv pv-fb">
      <div className="pv-head">
        <Avatar name={p.name} url={p.avatar} />
        <span>
          <b>{p.name}</b>
          <span className="pv-sub">
            Just now · <Globe aria-hidden="true" />
          </span>
        </span>
      </div>
      {p.caption ? <p className="pv-text">{p.caption}</p> : <p className="pv-text muted">Your caption appears here.</p>}
      <MediaBox media={p.media} ratio={p.ratio} fit={p.fit} slide={p.slide} />
      <GridNote media={p.media} platform="Facebook" />
      <div className="pv-actions">
        <span>
          <ThumbsUp aria-hidden="true" /> Like
        </span>
        <span>
          <MessageCircle aria-hidden="true" /> Comment
        </span>
        <span>
          <Share2 aria-hidden="true" /> Share
        </span>
      </div>
    </div>
  );
}

export function TikTokPreview(p: { name: string; caption: string; media: Media; fit: "fit" | "crop"; slide: Slide }) {
  return (
    <div className="pv pv-tt">
      <MediaBox media={p.media} ratio={9 / 16} fit={p.fit} tall slide={p.slide} />
      <div className="pv-tt-side" aria-hidden="true">
        <Heart />
        <MessageCircle />
        <Share2 />
      </div>
      <div className="pv-tt-text">
        <b>@{p.name}</b>
        <p className="clamp">{p.caption || "Your caption appears here."}</p>
        <span className="pv-sub">
          <Music2 aria-hidden="true" /> {p.media?.kind === "video" ? "Original sound" : "No sound"}
        </span>
      </div>
    </div>
  );
}
