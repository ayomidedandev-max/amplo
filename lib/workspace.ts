// Who is signed in, and which workspace they're working in.
import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Organization = {
  id: string;
  name: string;
  parent_organization: string | null;
  kind: string;
  description: string | null;
  timezone: string;
};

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

/** The person's workspace (the first one for now), or null if they haven't made one. */
export async function getOrganization(userId: string): Promise<(Organization & { role: string }) | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("role, organizations(id, name, parent_organization, kind, description, timezone)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data?.organizations) return null;
  const org = (Array.isArray(data.organizations) ? data.organizations[0] : data.organizations) as Organization;
  return { ...org, role: data.role as string };
}

/** Signed in AND has a workspace; otherwise sends them to the right step. */
export async function requireWorkspace() {
  const user = await requireUser();
  const org = await getOrganization(user.id);
  if (!org) redirect("/onboarding");
  return { user, org };
}
