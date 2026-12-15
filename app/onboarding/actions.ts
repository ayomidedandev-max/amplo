"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { deleteOriginal, downloadOriginal } from "@/lib/media";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getOrganization, requireAdmin, requireUser, setActiveWorkspace } from "@/lib/workspace";

export type WorkspaceState = { status: "idle" } | { status: "error"; message: string };

const KINDS = ["student_association", "faith_group", "non_profit", "small_business", "other"];

function validZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Step 2: name and type. The workspace is created here; details come next. */
export async function createWorkspace(_prev: WorkspaceState, formData: FormData): Promise<WorkspaceState> {
  const user = await requireUser();
  // "Create a new workspace" from the account screen is allowed even when you already have one.
  const creatingAnother = formData.get("another") === "1";
  if (!creatingAnother && (await getOrganization(user.id))) redirect("/onboarding/details");

  const name = String(formData.get("name") || "").trim();
  const kind = String(formData.get("kind") || "student_association");
  const tz = String(formData.get("timezone") || "");
  const timezone = tz && validZone(tz) ? tz : "Africa/Lagos";

  const yourName = formData.has("your_name") ? String(formData.get("your_name") || "").trim() : null;
  if (yourName !== null && !yourName) return { status: "error", message: "Type your name." };
  if (yourName && yourName.length > 60) return { status: "error", message: "Keep your name under 60 characters." };
  if (!name) return { status: "error", message: "Give your workspace a name." };
  if (name.length > 120) return { status: "error", message: "The name can be at most 120 characters." };
  if (!KINDS.includes(kind)) return { status: "error", message: "Choose what your organization does." };

  const supabase = await createClient();
  if (yourName) await supabase.auth.updateUser({ data: { display_name: yourName.replace(/\s+/g, " ") } });
  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_name: name,
    p_parent_organization: "",
    p_kind: kind,
    p_description: "",
    p_timezone: timezone,
  });
  if (error) return { status: "error", message: `Couldn't create the workspace: ${error.message}` };
  if (orgId) {
    await createAdminClient().from("organizations").update({ onboarded_at: null }).eq("id", orgId);
    await setActiveWorkspace(orgId as string); // the new workspace becomes the one you're in
  }
  redirect("/onboarding/details");
}

/** Step 3: the rest of the workspace details. */
export async function saveDetails(_prev: WorkspaceState, formData: FormData): Promise<WorkspaceState> {
  const { org } = await requireAdmin();
  const name = String(formData.get("name") ?? org.name).trim();
  const parent = String(formData.get("parent") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const timezone = String(formData.get("timezone") || org.timezone);
  if (!name) return { status: "error", message: "The workspace needs a name." };
  if (name.length > 120) return { status: "error", message: "The name can be at most 120 characters." };
  if (parent.length > 160) return { status: "error", message: "Keep the organization name under 160 characters." };
  if (description.length > 280) return { status: "error", message: "Keep the description under 280 characters." };
  if (!validZone(timezone)) return { status: "error", message: "Choose a time zone from the list." };
  const { error } = await createAdminClient()
    .from("organizations")
    .update({ name, parent_organization: parent || null, description: description || null, timezone })
    .eq("id", org.id);
  if (error) return { status: "error", message: error.message };
  revalidatePath("/", "layout");
  redirect(org.onboarded_at ? "/settings" : "/onboarding/icon");
}

/** Workspace icon: the uploaded picture becomes a 256 px square. */
export async function saveLogo(
  uploadPath: string,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const { org } = await requireAdmin();
  try {
    const original = await downloadOriginal(org.id, uploadPath);
    const png = await sharp(original)
      .rotate()
      .resize(256, 256, { fit: "cover", position: "attention" })
      .jpeg({ quality: 88 })
      .toBuffer();
    const admin = createAdminClient();
    const path = `logos/${org.id}.jpg`;
    const { error } = await admin.storage
      .from("media")
      .upload(path, png, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
    if (error) throw error;
    const url = `${admin.storage.from("media").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    await admin.from("organizations").update({ logo_url: url }).eq("id", org.id);
    await deleteOriginal(uploadPath);
    revalidatePath("/", "layout");
    return { ok: true, url };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Couldn't save the picture." };
  }
}

export async function removeLogo() {
  const { org } = await requireAdmin();
  const admin = createAdminClient();
  await admin.storage.from("media").remove([`logos/${org.id}.jpg`]);
  await admin.from("organizations").update({ logo_url: null }).eq("id", org.id);
  revalidatePath("/", "layout");
}

/** Last step: setup is done, go to the new workspace's Home. */
export async function finishOnboarding() {
  const { org } = await requireAdmin();
  await createAdminClient()
    .from("organizations")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", org.id)
    .is("onboarded_at", null);
  redirect("/home?welcome=1");
}
