// A connected account's picture with a small platform badge at the bottom-right.

import { useId } from "react";
import { Plus } from "lucide-react";
export function PlatformBadge({ platform, size = 20 }: { platform: string; size?: number }) {
  // Own id per badge: a gradient borrowed from a badge that is hidden would not draw.
  const gradient = `ig-${useId().replace(/[^\w-]/g, "")}`;
  if (platform === "linkedin")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="platform-badge" aria-label="LinkedIn" role="img">
        <rect width="24" height="24" rx="5" fill="#0A66C2" />
        <rect x="5" y="9.5" width="3" height="9" fill="#fff" />
        <circle cx="6.5" cy="6.5" r="1.8" fill="#fff" />
        <path
          d="M10.5 9.5h2.9v1.3c.5-.9 1.6-1.5 2.9-1.5 2.3 0 3.2 1.4 3.2 3.9v5.3h-3v-4.7c0-1.2-.4-1.9-1.4-1.9-1.1 0-1.6.8-1.6 1.9v4.7h-3z"
          fill="#fff"
        />
      </svg>
    );
  if (platform === "tiktok")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="platform-badge" aria-label="TikTok" role="img">
        <rect width="24" height="24" rx="6" fill="#000" />
        <path
          d="M15.6 5c.3 1.6 1.3 2.7 3 2.9v2.4c-1.1 0-2.1-.3-3-.9v4.6c0 2.6-2 4.5-4.5 4.5S6.6 16.6 6.6 14c0-2.6 2.2-4.6 4.8-4.4v2.5c-1.2-.3-2.3.6-2.3 1.9 0 1.1.9 2 2 2 1.2 0 2-.9 2-2.2V5z"
          fill="#fff"
        />
      </svg>
    );
  if (platform === "instagram")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="platform-badge" aria-label="Instagram" role="img">
        <defs>
          <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#FEDA75" />
            <stop offset="0.35" stopColor="#FA7E1E" />
            <stop offset="0.6" stopColor="#D62976" />
            <stop offset="1" stopColor="#4F5BD5" />
          </linearGradient>
        </defs>
        <rect width="24" height="24" rx="6" fill={`url(#${gradient})`} />
        <rect x="5" y="5" width="14" height="14" rx="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.8" />
        <circle cx="16.3" cy="7.7" r="1.1" fill="#fff" />
      </svg>
    );
  if (platform === "facebook")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="platform-badge" aria-label="Facebook" role="img">
        <rect width="24" height="24" rx="6" fill="#1877F2" />
        <path
          d="M13.4 20v-6.2h2.1l.3-2.4h-2.4V9.9c0-.7.2-1.2 1.2-1.2h1.3V6.6c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3v1.7H8.7v2.4h2.1V20z"
          fill="#fff"
        />
      </svg>
    );
  if (platform === "x")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="platform-badge" aria-label="X" role="img">
        <rect width="24" height="24" rx="6" fill="#000" />
        <path d="M6.2 6h3.6l2.9 4 3.4-4h1.6l-4.3 5 4.7 6.9h-3.6l-3.1-4.4L7.6 18H6l4.6-5.3z" fill="#fff" />
      </svg>
    );
  if (platform === "youtube")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="platform-badge" aria-label="YouTube" role="img">
        <rect width="24" height="24" rx="6" fill="#FF0000" />
        <path d="M10 8.5v7l6-3.5z" fill="#fff" />
      </svg>
    );
  return null;
}

export function AccountAvatar({
  platform,
  username,
  avatarUrl,
  size = 56,
}: {
  platform: string;
  username: string | null;
  avatarUrl?: string | null;
  size?: number;
}) {
  return (
    <span className="acct-avatar" style={{ width: size, height: size }}>
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt="" width={size} height={size} />
      ) : (
        <span className="acct-initial" style={{ fontSize: size * 0.4 }} aria-hidden="true">
          {(username ?? "?").replace(/^@/, "").charAt(0).toUpperCase()}
        </span>
      )}
      <PlatformBadge platform={platform} size={Math.round(size * 0.38)} />
    </span>
  );
}

type Acct = { id: string; platform: string; username: string | null; status: string; avatar_url?: string | null };

/** The row of connected accounts under the greeting on Home. */
export function AccountsRow({ accounts, canAdd }: { accounts: Acct[]; canAdd: boolean }) {
  return (
    <div className="accounts-row" role="list" aria-label="Connected accounts">
      {accounts.map((a) => (
        <a key={a.id} href="/settings" className="acct" role="listitem">
          <AccountAvatar platform={a.platform} username={a.username} avatarUrl={a.avatar_url} />
          <span className="acct-name">{a.platform === "instagram" ? `@${a.username}` : a.username}</span>
          <span className={`acct-status ${a.status}`}>
            {a.status === "connected" ? "Connected" : a.status === "expiring" ? "Reconnect soon" : "Reconnect"}
          </span>
        </a>
      ))}
      {canAdd && (
        <a href="/onboarding/connect" className="acct" role="listitem">
          <span className="acct-avatar acct-add" style={{ width: 56, height: 56 }} aria-hidden="true">
            <Plus />
          </span>
          <span className="acct-name">Add account</span>
          <span className="acct-status">&nbsp;</span>
        </a>
      )}
    </div>
  );
}
