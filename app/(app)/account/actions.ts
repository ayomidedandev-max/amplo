"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/workspace";

export type AccountState = { status: "idle" } | { status: "error"; message: string };

/** Edit account details: name and role (the photo saves as soon as it's picked). */
export async function saveAccount(_prev: AccountState, formData: FormData): Promise<AccountState> {
  await requireUser();
  const name = String(formData.get("display_name") || "")
    .trim()
    .replace(/\s+/g, " ");
  const role = String(formData.get("job_title") || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!name) return { status: "error", message: "Add your name so your team knows who you are." };
  if (name.length > 60) return { status: "error", message: "Keep your name under 60 characters." };
  if (role.length > 60) return { status: "error", message: "Keep your role under 60 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { display_name: name, job_title: role || null } });
  if (error) {
    console.error("[account] save details:", error.message);
    return { status: "error", message: "Couldn't save your details. Try again." };
  }
  revalidatePath("/", "layout");
  redirect("/account/edit?saved=1");
}
