"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { ENDING_MAX } from "@/lib/whatsapp";
import { requireWorkspace } from "@/lib/workspace";

/** Remembers the line this workspace ends its WhatsApp messages with. */
export async function saveEnding(text: string) {
  const { org } = await requireWorkspace();
  const ending = String(text ?? "")
    .trim()
    .slice(0, ENDING_MAX);
  const { error } = await createAdminClient()
    .from("organizations")
    .update({ whatsapp_ending: ending || null })
    .eq("id", org.id);
  if (error) console.error("[share] ending:", error.message);
  return !error;
}
