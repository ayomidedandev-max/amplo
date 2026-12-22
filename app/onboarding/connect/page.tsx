import { facebookOn } from "@/lib/config";
import { INSTAGRAM_EARLY_ACCESS } from "@/lib/early-access";
import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AccountsRow, PlatformBadge } from "@/components/account-avatar";
import { createClient } from "@/lib/supabase/server";
import { OnboardShell } from "@/components/onboard-shell";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Connect accounts" };

export default async function Connect({ searchParams }: PageProps<"/onboarding/connect">) {
  const { org } = await requireWorkspace();
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const connected = typeof params.connected === "string" ? params.connected : null;
  const supabase = await createClient();
  const { data: accounts } = await supabase
    .from("social_account_summaries")
    .select("id, platform, username, status, avatar_url")
    .eq("organization_id", org.id)
    .neq("status", "removed")
    .order("created_at");
  const next = org.onboarded_at ? "/home" : "/onboarding/team";
  return (
    <OnboardShell step={5} back="/onboarding/icon">
      <div className="stack-sm">
        <h1>Connect your accounts</h1>
        <p className="muted">
          Plug in your accounts and {APP_NAME} does the heavy lifting. We never see your password, and you can
          disconnect at any time.
        </p>
      </div>
      {error && <p className="notice error">{error}</p>}
      {connected && <p className="notice success">Connected {connected}.</p>}
      {accounts && accounts.length > 0 && <AccountsRow accounts={accounts} canAdd={false} />}
      {org.role !== "admin" && (
        <p className="notice info">Only admins can connect accounts. Ask an admin of {org.name} to do this step.</p>
      )}
      <div className="stack-sm callout">
        <b className="small">Quick check before you connect</b>
        <ul className="checklist">
          <li>
            <span>
              Your Instagram is a <b>Business or Creator</b> account.
              <span className="hint" style={{ display: "block" }}>
                It&apos;s free, and you can switch back any time.
              </span>
              <details className="fold switch-guide">
                <summary>How do I switch my account?</summary>
                <ol>
                  <li>Open the Instagram app and go to your profile.</li>
                  <li>Tap the menu, then Settings.</li>
                  <li>Tap Account type and tools.</li>
                  <li>Tap Switch to professional account, then pick Creator or Business.</li>
                </ol>
                <p className="hint">Already see &quot;Switch to personal account&quot; there? Then you&apos;re set.</p>
              </details>
            </span>
          </li>
          <li>
            <span>
              You know the login for your organization&apos;s account.
              <span className="hint" style={{ display: "block" }}>
                Instagram opens so you can log in.
              </span>
            </span>
          </li>
        </ul>
      </div>
      <div className="connect-list">
        <div className="connect-option">
          <a className="button block" href="/api/auth/meta/login">
            <PlatformBadge platform="instagram" size={22} />
            Connect Instagram
          </a>
          {INSTAGRAM_EARLY_ACCESS && !accounts?.some((a) => a.platform === "instagram") && (
            <span className="hint">
              Instagram is in early access, so it only works if you&apos;ve been invited.{" "}
              <Link href="/early-access">Ask for a spot</Link>
            </span>
          )}
        </div>
        {facebookOn() && (
          <div className="connect-option">
            <a className="button secondary block" href="/api/auth/meta/login?for=facebook">
              <PlatformBadge platform="facebook" size={22} />
              Connect Facebook Page
            </a>
            <span className="hint">Sign in with a Facebook account that can post on the Page.</span>
          </div>
        )}
        <div className="connect-option">
          <a className="button secondary block" href="/api/auth/linkedin/login">
            <PlatformBadge platform="linkedin" size={22} />
            Connect LinkedIn
          </a>
          <span className="hint">Posts go to the LinkedIn profile you sign in with.</span>
        </div>
        <div className="connect-option">
          <a className="button secondary block" href="/api/auth/tiktok/login">
            <PlatformBadge platform="tiktok" size={22} />
            Connect TikTok
          </a>
          <span className="hint">
            While TikTok is reviewing {APP_NAME}, only test accounts can connect and posts stay private.
          </span>
        </div>
      </div>
      <div className="stack-sm">
        <span className="small muted">Coming soon</span>
        <ul className="soon-list">
          {[
            ...(facebookOn() ? [] : [{ platform: "facebook", name: "Facebook Page" }]),
            { platform: "linkedin", name: "LinkedIn company Page" },
            { platform: "x", name: "X (Twitter)" },
            { platform: "youtube", name: "YouTube Shorts" },
          ].map((p) => (
            <li key={p.name}>
              <PlatformBadge platform={p.platform} size={24} />
              <span className="soon-name">{p.name}</span>
              <span className="pill">Soon</span>
            </li>
          ))}
        </ul>
      </div>
      {accounts && accounts.length > 0 ? (
        <Link href={next} className="button block">
          Continue <ArrowRight aria-hidden="true" />
        </Link>
      ) : (
        <Link href={next} className="button skip block">
          Skip for now
        </Link>
      )}
    </OnboardShell>
  );
}
