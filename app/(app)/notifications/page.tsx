import { EmptyState } from "@/components/shapes";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Link2Off,
  PartyPopper,
  Trash2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { emailEnabled } from "@/lib/notify";
import { vapidKeys } from "@/lib/push-keys";
import { createClient } from "@/lib/supabase/server";
import { formatInZone } from "@/lib/time";
import { requireWorkspace } from "@/lib/workspace";
import { MarkRead } from "./mark-read";
import { PushToggle } from "./push-toggle";

export const metadata = { title: "Notifications" };

const ICONS: Record<string, { icon: LucideIcon; tone?: "good" | "bad" | "event" }> = {
  published: { icon: CheckCircle2, tone: "good" },
  failed: { icon: AlertTriangle, tone: "bad" },
  disconnected: { icon: Link2Off, tone: "bad" },
  invite_accepted: { icon: UserPlus },
  removed_on_platform: { icon: Trash2 },
  campaign_reminder: { icon: PartyPopper, tone: "event" },
};

export default async function Notifications() {
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, created_at, read_at")
    .eq("user_id", user.id)
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Notifications</h1>
          <p className="muted">What went out, anything that needs a fix, and news from your team.</p>
        </div>
      </header>
      <MarkRead unread={unread} />

      <section className="card stack-sm">
        <h2>On your phone or computer</h2>
        <p className="small muted">Get a pop-up notification on this device, even when the app isn&apos;t open.</p>
        <PushToggle publicKey={vapidKeys().publicKey} />
        <p className="small muted">
          {emailEnabled()
            ? "Failed posts and disconnected accounts are also sent by email."
            : "Email alerts will switch on once the app has its own domain."}
        </p>
      </section>

      <section className="card stack-sm">
        <h2>Recent</h2>
        {items.length === 0 ? (
          <EmptyState tone="sun">
            All quiet for now. You&apos;ll hear from us here when a post goes out, if one needs a hand, or when someone
            joins the team.
          </EmptyState>
        ) : (
          <ul className="list notif-list">
            {items.map((n) => {
              const { icon: Icon, tone } = ICONS[n.type] ?? { icon: Bell };
              const inner = (
                <>
                  <span className={`notif-icon ${tone ?? ""}`} aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="item-body">
                    <b>{n.title}</b>
                    {n.body && <span className="small muted">{n.body}</span>}
                    <span className="small muted">{formatInZone(n.created_at, org.timezone)}</span>
                  </span>
                </>
              );
              return (
                <li key={n.id} className={n.read_at ? "" : "unread"}>
                  {n.link ? (
                    <Link href={n.link} className="notif-link">
                      {inner}
                    </Link>
                  ) : (
                    <span className="notif-link">{inner}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
