// Plan limits. Nothing is limited until PLAN_LIMITS=on is set in Vercel (when payments open).
// Limits only stop NEW things: nothing anyone already has is removed, and scheduled posts still go out.
import "server-only";
import { limitMessage, PLAN_LIMITS, type Limited, type PlanId } from "@/lib/plans";
import { createAdminClient } from "@/lib/supabase/admin";

export const limitsOn = () => process.env.PLAN_LIMITS === "on";

const GB = 1024 ** 3;

/** Free, unless there's a paid plan that hasn't run out. */
export function activePlan(row: { plan: string; paid_until: string | null } | null | undefined): PlanId {
  if (!row || (row.plan !== "pro" && row.plan !== "team")) return "free";
  return row.paid_until && new Date(row.paid_until) < new Date() ? "free" : row.plan;
}

export async function planOfPerson(userId: string): Promise<PlanId> {
  const { data, error } = await createAdminClient()
    .from("subscriptions")
    .select("plan, paid_until")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return activePlan(data);
}

/** A workspace runs on its owner's plan. */
export async function planOfWorkspace(orgId: string): Promise<{ plan: PlanId; ownerId: string | null }> {
  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("created_by")
    .eq("id", orgId)
    .maybeSingle();
  if (error) throw error;
  const ownerId = (data?.created_by as string | null) ?? null;
  return { plan: ownerId ? await planOfPerson(ownerId) : "free", ownerId };
}

const monthStart = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
};

async function countOf(q: PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}
const HEAD = { count: "exact", head: true } as const;

async function ownedIds(ownerId: string | null, orgId: string) {
  if (!ownerId) return [orgId];
  const { data, error } = await createAdminClient().from("organizations").select("id").eq("created_by", ownerId);
  if (error) throw error;
  return (data ?? []).map((o) => o.id as string);
}

/** How much of something is in use. Storage is in GB. */
export async function usageOf(what: Limited, orgId: string, ownerId: string | null): Promise<number> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  switch (what) {
    case "workspaces":
      return ownerId ? countOf(db.from("organizations").select("id", HEAD).eq("created_by", ownerId)) : 0;
    case "accounts":
      return countOf(
        db
          .from("social_accounts")
          .select("id", HEAD)
          .eq("organization_id", orgId)
          .in("status", ["connected", "expiring"]),
      );
    case "teammates": {
      // Everyone but the owner, plus invites still waiting (they hold a seat).
      const [members, waiting] = await Promise.all([
        countOf(db.from("memberships").select("user_id", HEAD).eq("organization_id", orgId)),
        countOf(
          db
            .from("invitations")
            .select("id", HEAD)
            .eq("organization_id", orgId)
            .is("accepted_at", null)
            .gt("expires_at", now),
        ),
      ]);
      return Math.max(0, members - 1) + waiting;
    }
    case "scheduled":
      // A linked Story goes out with its main post, so it isn't counted on its own.
      return countOf(
        db
          .from("posts")
          .select("id", HEAD)
          .eq("organization_id", orgId)
          .eq("status", "scheduled")
          .is("parent_post_id", null)
          .is("deleted_at", null),
      );
    case "events":
      return countOf(db.from("events").select("id", HEAD).eq("organization_id", orgId).gt("starts_at", now));
    case "hashtagSets":
      return countOf(db.from("hashtag_sets").select("id", HEAD).eq("organization_id", orgId));
    case "storageGb": {
      if (!ownerId) return 0;
      const { data, error } = await db.rpc("owner_storage_bytes", { p_owner: ownerId });
      if (error) throw error;
      return Number(data ?? 0) / GB;
    }
    case "aiCaptions":
    case "studioPlans":
      return countOf(
        db
          .from("ai_requests")
          .select("id", HEAD)
          .in("organization_id", await ownedIds(ownerId, orgId))
          .eq("kind", what === "aiCaptions" ? "caption" : "studio")
          .gte("created_at", monthStart()),
      ).then((n) => (what === "studioPlans" ? Math.ceil(n / 5) : n)); // a plan is recorded as 5 units
  }
}

/**
 * How many more of something this workspace can add. Infinity when limits are off, when the plan has no limit,
 * or when the check itself fails: a database hiccup must never stop someone posting.
 */
export async function roomFor(what: Limited, orgId: string): Promise<{ left: number; message: string }> {
  if (!limitsOn()) return { left: Infinity, message: "" };
  try {
    const { plan, ownerId } = await planOfWorkspace(orgId);
    const limit = PLAN_LIMITS[plan][what];
    const message = limitMessage(plan, what);
    if (limit === Infinity) return { left: Infinity, message };
    return { left: Math.max(0, limit - (await usageOf(what, orgId, ownerId))), message };
  } catch (err) {
    console.error("[limits]", what, err);
    return { left: Infinity, message: "" };
  }
}

/** null = go ahead; otherwise the message to show. */
export async function blockedBy(what: Limited, orgId: string, adding = 1): Promise<string | null> {
  const { left, message } = await roomFor(what, orgId);
  return left >= adding ? null : message;
}

/** Can this person own one more workspace? */
export async function workspaceBlocked(userId: string): Promise<string | null> {
  if (!limitsOn()) return null;
  try {
    const plan = await planOfPerson(userId);
    return (await usageOf("workspaces", "", userId)) < PLAN_LIMITS[plan].workspaces
      ? null
      : limitMessage(plan, "workspaces");
  } catch (err) {
    console.error("[limits] workspaces", err);
    return null;
  }
}

/** Accounts about to be connected: reconnecting one that's already in use never counts as new. */
export async function accountsBlocked(orgId: string, platform: string, externalIds: string[]): Promise<string | null> {
  if (!limitsOn()) return null;
  const { data } = await createAdminClient()
    .from("social_accounts")
    .select("external_id")
    .eq("organization_id", orgId)
    .eq("platform", platform)
    .in("external_id", externalIds)
    .in("status", ["connected", "expiring"]);
  const adding = externalIds.length - (data?.length ?? 0);
  return adding > 0 ? blockedBy("accounts", orgId, adding) : null;
}

/** Someone accepting an invite already holds a seat, so only actual members are counted here. */
export async function seatBlocked(orgId: string, userId: string): Promise<string | null> {
  if (!limitsOn()) return null;
  try {
    const { data } = await createAdminClient().from("memberships").select("user_id").eq("organization_id", orgId);
    const members = (data ?? []).map((m) => m.user_id as string);
    if (members.includes(userId)) return null;
    const { plan } = await planOfWorkspace(orgId);
    return members.length - 1 < PLAN_LIMITS[plan].teammates
      ? null
      : "This workspace's team is full. Ask whoever invited you to make room, then open this link again.";
  } catch (err) {
    console.error("[limits] seat", err);
    return null;
  }
}

/** How long this workspace's "Recently deleted" posts are kept. */
export async function keepDeletedDays(orgId: string): Promise<number> {
  if (!limitsOn()) return PLAN_LIMITS.free.keepDeletedDays;
  try {
    return PLAN_LIMITS[(await planOfWorkspace(orgId)).plan].keepDeletedDays;
  } catch {
    return PLAN_LIMITS.free.keepDeletedDays;
  }
}

/** Workspaces whose owner is on a paid plan (their deleted posts are kept longer). Throws if it can't tell. */
export async function paidWorkspaceIds(): Promise<string[]> {
  if (!limitsOn()) return [];
  const db = createAdminClient();
  const { data: subs, error } = await db.from("subscriptions").select("user_id, plan, paid_until").neq("plan", "free");
  if (error) throw error;
  const owners = (subs ?? []).filter((x) => activePlan(x) !== "free").map((x) => x.user_id as string);
  if (!owners.length) return [];
  const { data, error: orgError } = await db.from("organizations").select("id").in("created_by", owners);
  if (orgError) throw orgError;
  return (data ?? []).map((o) => o.id as string);
}

/** When a workspace's owner leaves, its longest-standing admin becomes the owner (and it uses their plan). */
export async function passOnOwnership(orgId: string, leaverId: string) {
  const db = createAdminClient();
  const { data: heir } = await db
    .from("memberships")
    .select("user_id")
    .eq("organization_id", orgId)
    .eq("role", "admin")
    .neq("user_id", leaverId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (heir)
    await db.from("organizations").update({ created_by: heir.user_id }).eq("id", orgId).eq("created_by", leaverId);
}
