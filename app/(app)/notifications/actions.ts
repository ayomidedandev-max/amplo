"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireUser, requireWorkspace } from "@/lib/workspace";

export async function markAllRead() {
  const { user, org } = await requireWorkspace();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("organization_id", org.id)
    .is("read_at", null);
  revalidatePath("/", "layout");
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Remembers this browser/phone so notifications can be pushed to it. */
export async function savePushSubscription(sub: Sub, userAgent: string) {
  const user = await requireUser();
  if (!/^https:\/\//.test(sub?.endpoint ?? "") || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false };
  await createAdminClient()
    .from("push_subscriptions")
    .upsert(
      {
        user_id: user.id,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
        user_agent: userAgent.slice(0, 300),
      },
      { onConflict: "endpoint" },
    );
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const user = await requireUser();
  await createAdminClient().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", user.id);
  return { ok: true };
}

/** Sends a test push to this person's devices. */
export async function sendTestPush() {
  const { user, org } = await requireWorkspace();
  const { notify } = await import("@/lib/notify");
  await notify(
    org.id,
    {
      type: "published",
      title: "Notifications are on",
      body: "This is what a notification looks like.",
      link: "/notifications",
    },
    { only: [user.id] },
  );
  revalidatePath("/", "layout");
  return { ok: true };
}
