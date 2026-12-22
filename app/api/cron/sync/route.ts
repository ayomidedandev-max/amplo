// Runs every 15 minutes (database timer):
// 1. checks recently published posts still exist on Instagram and Facebook,
// 2. moves posts deleted there into "Recently deleted",
// 3. permanently removes posts that have been in "Recently deleted" for over 7 days (30 on paid plans).
import { PLATFORM_NAME, accountHandle } from "@/lib/platforms";
import { NextRequest, NextResponse } from "next/server";
import { isValidCronRequest } from "@/lib/cron-secret";
import { decrypt } from "@/lib/crypto";
import { pagePostExists } from "@/lib/facebook";
import { instagramMediaExists } from "@/lib/meta";
import { refreshProfiles } from "@/lib/avatars";
import { keepDeletedDays, paidWorkspaceIds } from "@/lib/limits";
import { PLAN_LIMITS } from "@/lib/plans";
import { notify, snippet } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;
const DAY = 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  if (!isValidCronRequest(request.headers.get("authorization"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const admin = createAdminClient();
  const now = new Date();

  // 1–2. Check up to 50 published posts from the last 90 days, least recently checked first.
  const { data: variants } = await admin
    .from("post_variants")
    .select("id, post_id, external_media_id, social_accounts(external_id, access_token_encrypted, status, platform)")
    .eq("status", "published")
    .is("removed_on_platform_at", null)
    .not("external_media_id", "is", null)
    .gte("published_at", new Date(now.getTime() - 90 * DAY).toISOString())
    .or(`checked_at.is.null,checked_at.lt.${new Date(now.getTime() - 15 * 60 * 1000).toISOString()}`)
    .order("checked_at", { ascending: true, nullsFirst: true })
    .limit(50);

  let removed = 0;
  const touchedPosts = new Map<string, Set<string>>(); // post → platforms it was deleted on
  for (const v of variants ?? []) {
    const account = (Array.isArray(v.social_accounts) ? v.social_accounts[0] : v.social_accounts) as {
      external_id: string;
      access_token_encrypted: string;
      status: string;
      platform: string;
    } | null;
    if (!account || account.status === "disconnected") continue;
    if (account.platform !== "instagram" && account.platform !== "facebook") {
      // LinkedIn and TikTok can't be checked for now.
      await admin.from("post_variants").update({ checked_at: now.toISOString() }).eq("id", v.id);
      continue;
    }
    let exists: boolean | null = null;
    try {
      const token = decrypt(account.access_token_encrypted);
      const id = v.external_media_id as string;
      exists =
        account.platform === "facebook"
          ? await pagePostExists(id, account.external_id, token)
          : await instagramMediaExists(id, token);
    } catch {
      exists = null;
    }
    if (exists === false) {
      removed++;
      const where = touchedPosts.get(v.post_id as string) ?? new Set<string>();
      touchedPosts.set(v.post_id as string, where.add(PLATFORM_NAME[account.platform]));
      await admin
        .from("post_variants")
        .update({ removed_on_platform_at: now.toISOString(), checked_at: now.toISOString() })
        .eq("id", v.id);
    } else {
      await admin.from("post_variants").update({ checked_at: now.toISOString() }).eq("id", v.id);
    }
  }

  // A post whose every published copy is gone moves to "Recently deleted".
  for (const [postId, platforms] of touchedPosts) {
    const { data: all } = await admin
      .from("post_variants")
      .select("status, removed_on_platform_at")
      .eq("post_id", postId);
    const published = (all ?? []).filter((x) => x.status === "published");
    if (published.length > 0 && published.every((x) => x.removed_on_platform_at)) {
      const { data: moved } = await admin
        .from("posts")
        .update({ deleted_at: now.toISOString(), deleted_reason: "platform", updated_at: now.toISOString() })
        .eq("id", postId)
        .is("deleted_at", null)
        .select("organization_id, caption");
      const where = [...platforms].join(" and ");
      if (moved?.[0])
        await notify(moved[0].organization_id, {
          type: "removed_on_platform",
          title: `A post was deleted on ${where}`,
          body: `“${snippet(moved[0].caption, 60)}” is gone from ${where}. It's in Recently deleted for ${await keepDeletedDays(moved[0].organization_id)} days if you want to post it again.`,
          link: "/home",
        });
    }
  }

  // Keep profile names and pictures fresh.
  await refreshProfiles(10);

  // Logins that run out within 7 days (LinkedIn's last 60 days): warn the admins once.
  const { data: expiring } = await admin
    .from("social_accounts")
    .update({ status: "expiring", updated_at: now.toISOString() })
    .eq("status", "connected")
    .neq("platform", "tiktok") // TikTok's day-long tokens renew themselves; its refresh token is checked below
    .not("token_expires_at", "is", null)
    .lt("token_expires_at", new Date(now.getTime() + 7 * DAY).toISOString())
    .select("organization_id, platform, username, token_expires_at");
  const { data: ttExpiring } = await admin
    .from("social_accounts")
    .update({ status: "expiring", updated_at: now.toISOString() })
    .eq("status", "connected")
    .eq("platform", "tiktok")
    .not("refresh_expires_at", "is", null)
    .lt("refresh_expires_at", new Date(now.getTime() + 7 * DAY).toISOString())
    .select("organization_id, platform, username, token_expires_at");
  for (const a of [...(expiring ?? []), ...(ttExpiring ?? [])]) {
    const name = `${PLATFORM_NAME[a.platform] ?? "Account"} ${accountHandle(a.platform, a.username)}`;
    await notify(
      a.organization_id,
      {
        type: "disconnected",
        title: `${name} needs reconnecting soon`,
        body: "Its login runs out within a week. Reconnect it in Settings so scheduled posts keep going out.",
        link: "/settings",
      },
      { roles: ["admin"] },
    );
  }

  // Event campaigns: a nudge when a draft is due within a day but nobody has scheduled it (once a day per event).
  const { data: waiting } = await admin
    .from("posts")
    .select("event_id, organization_id, events(name)")
    .eq("status", "draft")
    .is("deleted_at", null)
    .not("event_id", "is", null)
    .gte("scheduled_at", now.toISOString())
    .lte("scheduled_at", new Date(now.getTime() + DAY).toISOString());
  const byEvent = new Map<string, { org: string; name: string; count: number }>();
  for (const w of waiting ?? []) {
    const ev = (Array.isArray(w.events) ? w.events[0] : w.events) as { name: string } | null;
    const cur = byEvent.get(w.event_id as string) ?? {
      org: w.organization_id as string,
      name: ev?.name ?? "your event",
      count: 0,
    };
    cur.count++;
    byEvent.set(w.event_id as string, cur);
  }
  for (const [eventId, e] of byEvent) {
    const link = `/events/${eventId}`;
    const { data: recent } = await admin
      .from("notifications")
      .select("id")
      .eq("type", "campaign_reminder")
      .eq("link", link)
      .gte("created_at", new Date(now.getTime() - DAY).toISOString())
      .limit(1);
    if (recent?.length) continue;
    await notify(e.org, {
      type: "campaign_reminder",
      title: `${e.name}: ${e.count === 1 ? "a post is" : `${e.count} posts are`} still a draft`,
      body: "It's due within a day but won't go out until someone schedules it.",
      link,
    });
  }

  // 3. Permanently remove posts deleted more than 7 days ago (30 on paid plans), including their photos.
  const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
  const old = (days: number) =>
    admin.from("posts").select("id, media(storage_path)").lt("deleted_at", ago(days)).limit(100);
  let expired: { id: string; media: unknown }[] = [];
  try {
    const paid = await paidWorkspaceIds();
    const { data: seven } = await (paid.length
      ? old(PLAN_LIMITS.free.keepDeletedDays).not("organization_id", "in", `(${paid.join(",")})`)
      : old(PLAN_LIMITS.free.keepDeletedDays));
    const { data: thirty } = paid.length
      ? await old(PLAN_LIMITS.pro.keepDeletedDays).in("organization_id", paid)
      : { data: [] };
    expired = [...(seven ?? []), ...(thirty ?? [])];
  } catch (err) {
    // Can't tell who's on a paid plan: remove nothing this time rather than something too early.
    console.error("[sync] plan lookup failed", err);
  }
  let purged = 0;
  for (const p of expired) {
    const paths = ((p.media ?? []) as { storage_path: string }[]).map((m) => m.storage_path);
    // Only delete a file if no other post (e.g. a "Post again" copy) still uses it.
    const { data: shared } = paths.length
      ? await admin
          .from("media")
          .select("storage_path")
          .in("storage_path", paths)
          .or(`post_id.is.null,post_id.neq.${p.id}`)
      : { data: [] };
    const keep = new Set((shared ?? []).map((m) => m.storage_path));
    const toDelete = paths.filter((x) => !keep.has(x));
    if (toDelete.length) await admin.storage.from("media").remove(toDelete);
    await admin.from("media").delete().eq("post_id", p.id);
    await admin.from("posts").delete().eq("id", p.id);
    purged++;
  }

  return NextResponse.json({ ok: true, checked: variants?.length ?? 0, removed, purged });
}
