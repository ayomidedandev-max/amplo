"use client";

import { Globe, Heart, MessageCircle, Music2, Repeat2, Send, Share2, ThumbsUp } from "lucide-react";
import { useState } from "react";

type Media = { kind: "video"; url: string } | { kind: "photos"; urls: string[] } | null;

function MediaBox({ media, ratio, fit, tall }: { media: Media; ratio: string; fit: "fit" | "crop"; tall?: boolean }) {
  if (!media) return <div className="pv-empty">Your photos or video appear here</div>;
  if (media.kind === "video")
    return (
      <div className="pv-media" style={{ aspectRatio: tall ? "9 / 16" : ratio }}>
        <video src={media.url} muted playsInline loop autoPlay />
      </div>
    );
  return (
    <div className="pv-media" style={{ aspectRatio: tall ? "9 / 16" : ratio }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={media.urls[0]} alt="" style={{ objectFit: fit === "fit" && !tall ? "contain" : "cover" }} />
      {media.urls.length > 1 && <span className="pv-count">1 / {media.urls.length}</span>}
    </div>
  );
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
  ratio: string;
  fit: "fit" | "crop";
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
      <MediaBox media={p.media} ratio={p.ratio} fit={p.fit} />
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
  ratio: string;
  fit: "fit" | "crop";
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
      <MediaBox media={p.media} ratio={p.ratio} fit={p.fit} />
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

export function TikTokPreview(p: { name: string; caption: string; media: Media; fit: "fit" | "crop" }) {
  return (
    <div className="pv pv-tt">
      <MediaBox media={p.media} ratio="9 / 16" fit={p.fit} tall />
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
