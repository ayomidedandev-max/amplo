"use client";

import { ChevronDown } from "lucide-react";
import { PlatformBadge } from "@/components/account-avatar";

/**
 * One platform's own settings, folded away under a header so the composer stays simple.
 * Opens by itself if something inside needs filling in when you try to post.
 */
export function PlatformSection({
  platform,
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  platform: string;
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      className="platform-section"
      open={defaultOpen || undefined}
      onInvalidCapture={(e) => {
        e.currentTarget.open = true;
      }}
    >
      <summary>
        <PlatformBadge platform={platform} size={22} />
        <span className="platform-section-title">
          <b>{title}</b>
          {summary && <span className="small muted">{summary}</span>}
        </span>
        <ChevronDown className="platform-section-chev" aria-hidden="true" />
      </summary>
      <div className="platform-section-body">{children}</div>
    </details>
  );
}
