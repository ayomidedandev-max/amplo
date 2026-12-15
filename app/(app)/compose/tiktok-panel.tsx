"use client";

import { useEffect, useState } from "react";
import { tiktokCreatorInfo, type TikTokCreator } from "./actions";

const PRIVACY_LABEL: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends (people you follow who follow you back)",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

export type TikTokInitial = {
  privacy_level: string;
  disable_comment: boolean;
  disable_duet: boolean;
  disable_stitch: boolean;
} | null;

/** The choices TikTok requires apps to show before posting: who can see it, interactions, and music consent. */
export function TikTokPanel({
  accountId,
  hasVideo,
  videoSeconds,
  initial,
}: {
  accountId: string;
  hasVideo: boolean;
  videoSeconds: number;
  initial?: TikTokInitial;
}) {
  const [info, setInfo] = useState<TikTokCreator | null>(null);
  const [privacy, setPrivacy] = useState(initial?.privacy_level ?? "");
  const [comment, setComment] = useState(initial ? !initial.disable_comment : false);
  const [duet, setDuet] = useState(initial ? !initial.disable_duet : false);
  const [stitch, setStitch] = useState(initial ? !initial.disable_stitch : false);
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    let live = true;
    tiktokCreatorInfo(accountId).then((r) => live && setInfo(r));
    return () => {
      live = false;
    };
  }, [accountId]);

  if (!info) return <p className="small muted">Checking your TikTok account…</p>;
  if (!info.ok) return <p className="notice error">TikTok: {info.message}</p>;
  const tooLong = hasVideo && info.maxVideoSeconds > 0 && videoSeconds > info.maxVideoSeconds;

  return (
    <div className="stack-sm ig-extras">
      <span className="small muted">TikTok · posting as {info.nickname}</span>
      <label className="field">
        Who can see this?
        <select name="tt_privacy" required value={privacy} onChange={(e) => setPrivacy(e.target.value)}>
          <option value="" disabled>
            Choose…
          </option>
          {info.privacyOptions.map((o) => (
            <option key={o} value={o}>
              {PRIVACY_LABEL[o] ?? o}
            </option>
          ))}
        </select>
        {info.privacyOptions.length === 1 && info.privacyOptions[0] === "SELF_ONLY" && (
          <span className="hint">
            Until TikTok approves Stack, posts can only be private. Your TikTok account must also be set to private.
          </span>
        )}
      </label>
      <div className="field">
        <span>Allow people to</span>
        <label className="check-row">
          <input
            type="checkbox"
            name="tt_comment"
            value="1"
            checked={comment && !info.commentDisabled}
            disabled={info.commentDisabled}
            onChange={(e) => setComment(e.target.checked)}
          />
          <span>
            Comment{info.commentDisabled && <span className="hint"> (turned off in your TikTok settings)</span>}
          </span>
        </label>
        {hasVideo && (
          <>
            <label className="check-row">
              <input
                type="checkbox"
                name="tt_duet"
                value="1"
                checked={duet && !info.duetDisabled}
                disabled={info.duetDisabled}
                onChange={(e) => setDuet(e.target.checked)}
              />
              <span>
                Duet{info.duetDisabled && <span className="hint"> (turned off in your TikTok settings)</span>}
              </span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                name="tt_stitch"
                value="1"
                checked={stitch && !info.stitchDisabled}
                disabled={info.stitchDisabled}
                onChange={(e) => setStitch(e.target.checked)}
              />
              <span>
                Stitch{info.stitchDisabled && <span className="hint"> (turned off in your TikTok settings)</span>}
              </span>
            </label>
          </>
        )}
      </div>
      {tooLong && (
        <p className="notice error">
          This TikTok account can post videos up to {Math.floor(info.maxVideoSeconds / 60)} min{" "}
          {info.maxVideoSeconds % 60 ? `${info.maxVideoSeconds % 60} s` : ""}. Trim the video or untick TikTok.
        </p>
      )}
      <label className="check-row">
        <input
          type="checkbox"
          name="tt_consent"
          value="1"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span className="small">
          By posting, you agree to TikTok&apos;s{" "}
          <a
            href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
            target="_blank"
            rel="noreferrer"
          >
            Music Usage Confirmation
          </a>
          . After you post, it can take a few minutes to appear on your TikTok profile.
        </span>
      </label>
    </div>
  );
}
