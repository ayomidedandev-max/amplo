"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/workspace";

export type NameState = { status: "idle" } | { status: "saved" } | { status: "error"; message: string };

/** Saves the name teammates see (instead of your email). */
export async function saveName(_prev: NameState, formData: FormData): Promise<NameState> {
  await requireUser();
  const name = String(formData.get("display_name") || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!name) return { status: "error", message: "Type your name." };
  if (name.length > 60) return { status: "error", message: "Keep it under 60 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { display_name: name } });
  if (error) return { status: "error", message: error.message };
  revalidatePath("/", "layout");
  return { status: "saved" };
}
