import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Where to go after connecting an account: back to setup while the workspace is new, otherwise Home. */
export async function afterConnect(organizationId: string) {
  const { data } = await createAdminClient()
    .from("organizations")
    .select("onboarded_at")
    .eq("id", organizationId)
    .maybeSingle();
  return data && !data.onboarded_at ? "/onboarding/connect" : "/home";
}
