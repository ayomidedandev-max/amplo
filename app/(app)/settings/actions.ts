"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireWorkspace } from "@/lib/workspace";

/** Disconnects an account: deletes its stored access token but keeps post history. */
export async function disconnectAccount(formData: FormData) {
  const { org } = await requireWorkspace();
  if (org.role !== "admin") return;
  const id = String(formData.get("account_id") || "");
  await createAdminClient()
    .from("social_accounts")
    .update({ status: "disconnected", access_token_encrypted: "revoked", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", org.id);
  revalidatePath("/settings");
  revalidatePath("/home");
}

/**
 * Removes a disconnected account from the workspace's lists. Its post history stays (so Recent posts still
 * show where things went), and connecting the same account again brings it back.
 */
export async function removeAccount(formData: FormData) {
  const { org } = await requireWorkspace();
  if (org.role !== "admin") return;
  const { data, error } = await createAdminClient()
    .from("social_accounts")
    .update({ status: "removed", access_token_encrypted: "revoked", updated_at: new Date().toISOString() })
    .eq("id", String(formData.get("account_id") || ""))
    .eq("organization_id", org.id)
    .eq("status", "disconnected")
    .select("id");
  revalidatePath("/settings");
  revalidatePath("/home");
  if (error || !data?.length) {
    if (error) console.error("[settings] remove account:", error.message);
    redirect("/settings?msg=remove-failed");
  }
  redirect("/settings?msg=removed");
}

/** Deletes a saved hashtag set. */
export async function deleteHashtagSet(formData: FormData) {
  const { org } = await requireWorkspace();
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  await supabase
    .from("hashtag_sets")
    .delete()
    .eq("id", String(formData.get("set_id") || ""))
    .eq("organization_id", org.id);
  revalidatePath("/settings");
}
