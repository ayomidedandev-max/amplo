"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { blockedBy, passOnOwnership } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";
import { listWorkspaces, requireAdmin, requireUser, setActiveWorkspace } from "@/lib/workspace";

export type InviteState =
  { status: "idle" } | { status: "created"; email: string; link: string } | { status: "error"; message: string };

/** Creates a 7-day invite link for one email address. */
export async function createInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { user, org } = await requireAdmin();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const role = formData.get("role") === "admin" ? "admin" : "editor";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "error", message: "Enter a valid email address." };
  if (email === user.email?.toLowerCase())
    return { status: "error", message: "That's you. You're already in this workspace." };

  const admin = createAdminClient();
  // Already a member?
  const { data: members } = await admin.from("memberships").select("user_id").eq("organization_id", org.id);
  for (const m of members ?? []) {
    const { data } = await admin.auth.admin.getUserById(m.user_id as string);
    if (data.user?.email?.toLowerCase() === email)
      return { status: "error", message: `${email} is already in this workspace.` };
  }
  // Replace any older unused invite for the same address.
  await admin.from("invitations").delete().eq("organization_id", org.id).eq("email", email).is("accepted_at", null);
  const full = await blockedBy("teammates", org.id);
  if (full) return { status: "error", message: full };
  const token = randomBytes(24).toString("base64url");
  const { error } = await admin
    .from("invitations")
    .insert({ organization_id: org.id, email, role, token, invited_by: user.id });
  if (error) {
    console.error("[team] invite:", error.message);
    return { status: "error", message: "Couldn't create the invite. Try again." };
  }
  revalidatePath("/settings");
  revalidatePath("/onboarding/team");
  return { status: "created", email, link: `${config.appUrl}/invite/${token}` };
}

export async function revokeInvite(formData: FormData) {
  const { org } = await requireAdmin();
  await createAdminClient()
    .from("invitations")
    .delete()
    .eq("id", String(formData.get("invite_id") || ""))
    .eq("organization_id", org.id);
  revalidatePath("/settings");
}

async function adminCount(orgId: string) {
  const { count } = await createAdminClient()
    .from("memberships")
    .select("user_id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("role", "admin");
  return count ?? 0;
}

export async function changeRole(formData: FormData) {
  const { user, org } = await requireAdmin();
  const memberId = String(formData.get("user_id") || "");
  const role = formData.get("role") === "admin" ? "admin" : "editor";
  if (memberId === user.id && role === "editor" && (await adminCount(org.id)) <= 1) {
    redirect(
      "/settings?error=" +
        encodeURIComponent("A workspace needs at least one admin. Make someone else an admin first."),
    );
  }
  await createAdminClient().from("memberships").update({ role }).eq("organization_id", org.id).eq("user_id", memberId);
  revalidatePath("/settings");
}

export async function removeMember(formData: FormData) {
  const { user, org } = await requireAdmin();
  const memberId = String(formData.get("user_id") || "");
  if (memberId === user.id) {
    redirect("/settings?error=" + encodeURIComponent("You can't remove yourself here. Use “Leave workspace” instead."));
  }
  await createAdminClient().from("memberships").delete().eq("organization_id", org.id).eq("user_id", memberId);
  await passOnOwnership(org.id, memberId);
  revalidatePath("/settings");
}

/** Leaves the current workspace (not allowed for the last admin). */
export async function leaveWorkspace(formData: FormData) {
  const user = await requireUser();
  const orgId = String(formData.get("org_id") || "");
  const mine = (await listWorkspaces(user.id)).find((w) => w.id === orgId);
  if (!mine) return;
  if (mine.role === "admin" && (await adminCount(orgId)) <= 1) {
    redirect(
      "/settings?error=" + encodeURIComponent("You're the only admin. Make someone else an admin before leaving."),
    );
  }
  await createAdminClient().from("memberships").delete().eq("organization_id", orgId).eq("user_id", user.id);
  await passOnOwnership(orgId, user.id);
  redirect("/home");
}

export async function switchWorkspace(formData: FormData) {
  const user = await requireUser();
  const orgId = String(formData.get("org_id") || "");
  if ((await listWorkspaces(user.id)).some((w) => w.id === orgId)) await setActiveWorkspace(orgId);
  redirect("/home");
}
