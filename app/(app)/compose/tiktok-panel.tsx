"use client";

import { APP_NAME } from "@/lib/brand";
import { useEffect, useState } from "react";
import { tiktokCreatorInfo, type TikTokCreator } from "./actions";

const PRIVACY_LABEL: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends (people you follow who follow you back)",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

export type TikTokInitial = {
  mode?: "direct" | "draft";
  auto_add_music?: boolean;
  privacy_level: string;
  disable_comment: boolean;
  disable_duet: boolean;
  disable_stitch: boolean;
} | null;

/** The choices TikTok requires apps to show before posting: who can see it, interactions, and music consent. */
export function TikTokPanel({
  accountId,
  hasVideo,
  hasPhotos,
  videoSeconds,
  initial,
}: {
  accountId: string;
  hasVideo: boolean;
  hasPhotos: boolean;
  videoSeconds: number;
  initial?: TikTokInitial;
}) {
  const [info, setInfo] = useState<TikTokCreator | null>(null);
  const [privacy, setPrivacy] = useState(initial?.privacy_level ?? "");
  const [comment, setComment] = useState(initial ? !initial.disable_comment : false);
  const [duet, setDuet] = useState(initial ? !initial.disable_duet : false);
  const [stitch, setStitch] = useState(initial ? !initial.disable_stitch : false);
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<"direct" | "draft">(initial?.mode ?? "direct");
  const [music, setMusic] = useState(initial?.auto_add_music ?? false);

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
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ padding: 0, marginBottom: 6 }}>How should it go to TikTok?</legend>
        <label className="check-row">
          <input
            type="radio"
            name="tt_mode"
            value="direct"
            checked={mode === "direct"}
            onChange={() => setMode("direct")}
          />
          <span>
            <b>Post straight to TikTok</b>
            <span className="hint" style={{ display: "block" }}>
              {hasPhotos
                ? 'Goes live right away. Photo posts are silent, unless you tick "Add a sound for me" below.'
                : "Goes live right away, with the video's own sound."}
            </span>
          </span>
        </label>
        <label className="check-row">
          <input
            type="radio"
            name="tt_mode"
            value="draft"
            checked={mode === "draft"}
            onChange={() => setMode("draft")}
          />
          <span>
            <b>Finish it in the TikTok app</b>
            <span className="hint" style={{ display: "block" }}>
              It lands in your TikTok inbox as a draft. Open TikTok to pick your own sound, add effects or text, then
              post it from there.
            </span>
          </span>
        </label>
      </fieldset>
      {mode === "direct" && (
        <>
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
                Until TikTok approves {APP_NAME}, posts can only be private. Your TikTok account must also be set to
                private.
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
                <span className="hint" style={{ display: "block" }}>
                  People can leave comments on it.
                </span>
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
                    <span className="hint" style={{ display: "block" }}>
                      People can post their own video side by side with yours.
                    </span>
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
                    <span className="hint" style={{ display: "block" }}>
                      People can use a few seconds of your video at the start of theirs.
                    </span>
                  </span>
                </label>
              </>
            )}
          </div>
          {hasPhotos && (
            <label className="check-row">
              <input
                type="checkbox"
                name="tt_music"
                value="1"
                checked={music}
                onChange={(e) => setMusic(e.target.checked)}
              />
              <span>
                Add a sound for me
                <span className="hint" style={{ display: "block" }}>
                  TikTok picks a popular sound to play over your photos. You won&apos;t know which one until it&apos;s
                  posted, and it can&apos;t be changed after. To choose the sound yourself, pick &quot;Finish it in the
                  TikTok app&quot; above.
                </span>
              </span>
            </label>
          )}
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
        </>
      )}
    </div>
  );
}
