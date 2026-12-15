// Tells a workspace's people that something happened: an in-app notification for everyone,
// a phone/browser push for anyone who turned it on, and an email for the important ones (once email is set up).
import "server-only";
import webpush from "web-push";
import { APP_NAME } from "@/lib/brand";
import { config } from "@/lib/config";
import { vapidKeys } from "@/lib/push-keys";
import { createAdminClient } from "@/lib/supabase/admin";

export type NotificationType =
  "published" | "failed" | "disconnected" | "invite_accepted" | "removed_on_platform" | "campaign_reminder";

/** Worth an email as well (once RESEND_API_KEY and EMAIL_FROM are set). */
const EMAIL_TYPES: NotificationType[] = ["failed", "disconnected"];

export type Notice = { type: NotificationType; title: string; body?: string; link?: string };

export const snippet = (caption: string, n = 70) => {
  const one = caption.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one || "(no caption)";
};

export function emailEnabled() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Never throws: a notification problem must not break publishing. */
export async function notify(
  organizationId: string,
  notice: Notice,
  opts: { only?: string[]; except?: string[]; roles?: ("admin" | "editor")[] } = {},
) {
  try {
    const admin = createAdminClient();
    let q = admin.from("memberships").select("user_id, role").eq("organization_id", organizationId);
    if (opts.roles) q = q.in("role", opts.roles);
    const { data: members } = await q;
    const userIds = (members ?? [])
      .map((m) => m.user_id as string)
      .filter((id) => (!opts.only || opts.only.includes(id)) && !opts.except?.includes(id));
    if (userIds.length === 0) return;

    await admin.from("notifications").insert(
      userIds.map((user_id) => ({
        organization_id: organizationId,
        user_id,
        type: notice.type,
        title: notice.title,
        body: notice.body ?? null,
        link: notice.link ?? null,
      })),
    );
    await Promise.allSettled([sendPush(userIds, notice), sendEmails(userIds, notice)]);
  } catch (err) {
    console.error("notify failed", err);
  }
}

async function sendPush(userIds: string[], notice: Notice) {
  const admin = createAdminClient();
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", userIds);
  if (!subs?.length) return;
  const { publicKey, privateKey } = vapidKeys();
  const contact = process.env.EMAIL_FROM?.match(/[^<\s]+@[^>\s]+/)?.[0];
  webpush.setVapidDetails(contact ? `mailto:${contact}` : config.appUrl, publicKey, privateKey);
  const payload = JSON.stringify({
    title: notice.title,
    body: notice.body ?? "",
    link: notice.link ?? "/notifications",
  });
  await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          TTL: 60 * 60 * 24,
        });
      } catch (err) {
        // 404/410: the browser dropped this subscription, so forget it.
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
        else console.error("push failed", code, err);
      }
    }),
  );
}

async function sendEmails(userIds: string[], notice: Notice) {
  if (!emailEnabled() || !EMAIL_TYPES.includes(notice.type)) return;
  const admin = createAdminClient();
  const emails: string[] = [];
  for (const id of userIds) {
    const { data } = await admin.auth.admin.getUserById(id);
    if (data.user?.email) emails.push(data.user.email);
  }
  const link = `${config.appUrl}${notice.link ?? "/notifications"}`;
  const esc = (s: string) =>
    s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  await Promise.allSettled(
    emails.map((to) =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to,
          subject: notice.title,
          text: `${notice.body ?? ""}\n\nOpen ${APP_NAME}: ${link}`,
          html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#111">
<p style="font-size:17px;font-weight:600;margin:0 0 8px">${esc(notice.title)}</p>
${notice.body ? `<p style="margin:0 0 16px;color:#444">${esc(notice.body)}</p>` : ""}
<a href="${esc(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Open ${esc(APP_NAME)}</a>
</div>`,
        }),
      }),
    ),
  );
}
