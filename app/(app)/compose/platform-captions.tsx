"use client";

import { PlatformBadge } from "@/components/account-avatar";
import { CAPTION_LIMIT, captionFor } from "@/lib/captions";
import { PLATFORM_NAME } from "@/lib/platforms";

export type PerPlatform = Record<string, { own: string | null; tags: boolean }>;

/**
 * "Change it for each platform": off by default, so one caption goes everywhere.
 * On: a tab per platform, each with its own caption (starts as the main one) and a hashtags switch.
 */
export function PlatformCaptions({
  platforms,
  main,
  tags,
  on,
  setOn,
  value,
  setValue,
  tab,
  setTab,
}: {
  platforms: string[];
  main: string;
  tags: string[];
  on: boolean;
  setOn: (v: boolean) => void;
  value: PerPlatform;
  setValue: (v: PerPlatform) => void;
  tab: string;
  setTab: (p: string) => void;
}) {
  const current = platforms.includes(tab) ? tab : platforms[0];
  const cfg = value[current] ?? { own: null, tags: true };
  const set = (p: string, next: Partial<{ own: string | null; tags: boolean }>) =>
    setValue({ ...value, [p]: { ...(value[p] ?? { own: null, tags: true }), ...next } });
  const text = captionFor({ main, own: cfg.own, tags, withTags: cfg.tags });
  const limit = CAPTION_LIMIT[current] ?? 2200;
  const name = PLATFORM_NAME[current] ?? current;

  return (
    <div className="pcap">
      <label className="check-row">
        <input type="checkbox" name="pcustom" value="1" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>
          <b>Change it for each platform</b>
          <span className="hint" style={{ display: "block" }}>
            A different caption or no hashtags on some platforms.
          </span>
        </span>
      </label>

      {on && (
        <div className="pcap-box">
          <div className="pcap-tabs" role="tablist" aria-label="Platform">
            {platforms.map((p) => {
              const c = value[p];
              const changed = !!c && (c.own !== null || !c.tags);
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={p === current}
                  className={p === current ? "on" : undefined}
                  onClick={() => setTab(p)}
                >
                  <PlatformBadge platform={p} size={18} />
                  {PLATFORM_NAME[p] ?? p}
                  {changed && <span className="pcap-dot" aria-label="changed" />}
                </button>
              );
            })}
          </div>

          <div className="field">
            <label htmlFor={`pc-${current}`} className="row">
              {name} caption
              <span className={`counter${text.length > limit ? " over" : ""}`}>
                {text.length.toLocaleString("en")} / {limit.toLocaleString("en")}
              </span>
            </label>
            <textarea
              id={`pc-${current}`}
              rows={5}
              value={cfg.own ?? main}
              onChange={(e) => set(current, { own: e.target.value })}
              placeholder="What do you want to say?"
            />
            {cfg.own === null ? (
              <span className="hint">Same as the main caption. Edit to change it for {name} only.</span>
            ) : (
              <button type="button" className="link-button" onClick={() => set(current, { own: null })}>
                Use the main caption again
              </button>
            )}
          </div>

          {tags.length > 0 && (
            <label className="check-row">
              <input type="checkbox" checked={cfg.tags} onChange={(e) => set(current, { tags: e.target.checked })} />
              <span>Include hashtags on {name}</span>
            </label>
          )}
        </div>
      )}

      {on &&
        platforms.map((p) => {
          const c = value[p] ?? { own: null, tags: true };
          return (
            <span key={p} hidden>
              <input type="hidden" name={`pcu_${p}`} value={c.own !== null ? "1" : "0"} />
              <input type="hidden" name={`pc_${p}`} value={c.own ?? ""} />
              <input type="hidden" name={`pt_${p}`} value={c.tags ? "1" : "0"} />
            </span>
          );
        })}
    </div>
  );
}
