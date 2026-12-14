"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrganization, requireUser } from "@/lib/workspace";

export type WorkspaceState = { status: "idle" } | { status: "error"; message: string };

const KINDS = ["student_association", "faith_group", "non_profit", "small_business", "other"];

export async function createWorkspace(_prev: WorkspaceState, formData: FormData): Promise<WorkspaceState> {
  const user = await requireUser();
  if (await getOrganization(user.id)) redirect("/home");

  const name = String(formData.get("name") || "").trim();
  const parent = String(formData.get("parent") || "").trim();
  const kind = String(formData.get("kind") || "student_association");
  const description = String(formData.get("description") || "").trim();
  const timezone = String(formData.get("timezone") || "Africa/Lagos");

  if (!name) return { status: "error", message: "Give your workspace a name." };
  if (name.length > 120) return { status: "error", message: "The name can be at most 120 characters." };
  if (!KINDS.includes(kind)) return { status: "error", message: "Choose what your organization does." };
  if (description.length > 280) return { status: "error", message: "Keep the description under 280 characters." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_organization", {
    p_name: name,
    p_parent_organization: parent,
    p_kind: kind,
    p_description: description,
    p_timezone: timezone,
  });
  if (error) return { status: "error", message: `Couldn't create the workspace: ${error.message}` };
  redirect("/onboarding/connect");
}
