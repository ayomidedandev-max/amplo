import { ExternalLink } from "lucide-react";
import { accountHandle, connectHref, PLATFORM_NAME } from "@/lib/platforms";

type Account = { id: string; platform: string; username: string | null };

/** What to do for each kind of account so it runs on your own login. */
function step(platform: string) {
  if (platform === "instagram" || platform === "facebook")
    return (
      <>
        Ask whoever manages it to add you as an admin of the Facebook Page and Instagram account in{" "}
        <a href="https://business.facebook.com/settings" target="_blank" rel="noopener noreferrer">
          Meta Business settings <ExternalLink size={13} aria-hidden="true" />
        </a>
        , then tap Reconnect.
      </>
    );
  if (platform === "tiktok")
    return <>TikTok accounts have one login. Tap Reconnect and sign in with your organization&apos;s TikTok login.</>;
  if (platform === "linkedin")
    return (
      <>
        This posts as their personal LinkedIn profile. Disconnect it, and connect your own profile if posts should go
        out as you.
      </>
    );
  return <>Tap Reconnect and sign in with your own login.</>;
}

/** Shown to admins when someone who connected accounts has left the team. */
export function Handover({ accounts, names }: { accounts: Account[]; names: (string | null)[] }) {
  const people = [...new Set(names.filter(Boolean))] as string[];
  const who = people.length === 1 ? people[0] : "Some former teammates";
  return (
    <div className="handover">
      <b>Hand over {accounts.length === 1 ? "this account" : "these accounts"}</b>
      <p className="small">
        {who} left the team, but{" "}
        {accounts.length === 1 ? "1 account still runs" : `${accounts.length} accounts still run`} on their login. They
        keep posting for now, but stop if {people.length === 1 ? "they lose" : "those people lose"} access on the
        platform.
      </p>
      <ul className="handover-list">
        {accounts.map((a) => (
          <li key={a.id}>
            <span className="handover-name">
              {accountHandle(a.platform, a.username)}{" "}
              <span className="muted">({PLATFORM_NAME[a.platform] ?? a.platform})</span>
            </span>
            <span className="small muted">{step(a.platform)}</span>
            {a.platform !== "linkedin" && (
              <a href={connectHref(a.platform)} className="button secondary small handover-go">
                Reconnect
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
