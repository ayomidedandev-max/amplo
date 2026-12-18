// Who is signed in, and which workspace they're working in.
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "stack_org";

export type Organization = {
  id: string;
  name: string;
  parent_organization: string | null;
  kind: string;
  kind_other: string | null;
  description: string | null;
  timezone: string;
  logo_url: string | null;
  onboarded_at: string | null;
};
export type Workspace = Organization & { role: "admin" | "editor" };

export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** The signed-in person, or a redirect to the sign-in page. */
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

/** Every workspace the person belongs to, oldest first. */
export async function listWorkspaces(userId: string): Promise<Workspace[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select(
      "role, created_at, organizations(id, name, parent_organization, kind, kind_other, description, timezone, logo_url, onboarded_at)",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? [])
    .map((m) => {
      const org = (Array.isArray(m.organizations) ? m.organizations[0] : m.organizations) as Organization | null;
      return org ? { ...org, role: m.role as Workspace["role"] } : null;
    })
    .filter((w): w is Workspace => !!w);
}

/** The workspace the person is working in: the one they last switched to, else their first. */
export async function getOrganization(userId: string): Promise<Workspace | null> {
  const all = await listWorkspaces(userId);
  if (all.length === 0) return null;
  const chosen = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  return all.find((w) => w.id === chosen) ?? all[0];
}

/** Signed in AND has a workspace; otherwise sends them to the right step. */
export async function requireWorkspace() {
  const user = await requireUser();
  const org = await getOrganization(user.id);
  if (!org) redirect("/onboarding");
  return { user, org };
}

/** Signed in, has a workspace, and is an admin of it. */
export async function requireAdmin() {
  const ctx = await requireWorkspace();
  if (ctx.org.role !== "admin") redirect("/settings?error=" + encodeURIComponent("Only admins can do that."));
  return ctx;
}

/** Remembers which workspace to show (used after switching or joining). */
export async function setActiveWorkspace(orgId: string) {
  (await cookies()).set(ACTIVE_ORG_COOKIE, orgId, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
