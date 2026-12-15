import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { OnboardShell } from "@/components/onboard-shell";
import { requireWorkspace } from "@/lib/workspace";

export const metadata = { title: "Connect accounts" };

export default async function Connect({ searchParams }: PageProps<"/onboarding/connect">) {
  const { org } = await requireWorkspace();
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  return (
    <OnboardShell step={3} back="/home">
      <div className="stack-sm">
        <p className="eyebrow desktop-only">Step 3 of 3</p>
        <h1>Connect your accounts</h1>
        <p className="muted">
          {APP_NAME} posts for you. We never see your password, and you can disconnect at any time.
        </p>
      </div>
      {error && <p className="notice error">{error}</p>}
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
                Not sure? In the Instagram app: Settings → Account type and tools.
              </span>
            </span>
          </li>
          <li>
            <span>
              You know the association account&apos;s login.
              <span className="hint" style={{ display: "block" }}>
                Instagram opens so you can log in.
              </span>
            </span>
          </li>
        </ul>
      </div>
      <a className="button block" href="/api/auth/meta/login">
        <Link2 aria-hidden="true" />
        Connect Instagram
      </a>
      <div className="stack-sm">
        <a className="button secondary block" href="/api/auth/linkedin/login">
          <Link2 aria-hidden="true" />
          Connect LinkedIn
        </a>
        <span className="hint" style={{ textAlign: "center" }}>
          Posts go to the LinkedIn profile you sign in with. Company Pages are coming later.
        </span>
      </div>
      <div className="stack-sm">
        <span className="small muted">Also coming</span>
        <div className="two-col">
          <div className="row card" style={{ padding: "12px 14px" }}>
            Facebook Page <span className="pill">Soon</span>
          </div>
          <div className="row card" style={{ padding: "12px 14px" }}>
            LinkedIn company Page <span className="pill">Soon</span>
          </div>
        </div>
      </div>
      <Link href="/home" className="muted" style={{ textAlign: "center" }}>
        I&apos;ll do this later
      </Link>
    </OnboardShell>
  );
}
