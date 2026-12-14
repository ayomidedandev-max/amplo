"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";

/** Cancels a scheduled post that hasn't gone out yet. */
export async function cancelScheduledPost(formData: FormData) {
  const { org } = await requireWorkspace();
  const id = String(formData.get("post_id") || "");
  // Check through RLS that this post belongs to the person's workspace.
  const supabase = await createClient();
  const { data: post } = await supabase.from("posts").select("id").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (!post) return;
  await createAdminClient().from("posts").delete().eq("id", id).eq("status", "scheduled");
  revalidatePath("/home");
}
