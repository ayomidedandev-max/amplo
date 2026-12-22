"use server";

import { plainMessage } from "@/lib/plain-errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { deleteOriginal, downloadOriginal } from "@/lib/media";
import { workspaceBlocked } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ORG_KIND_VALUES } from "@/lib/org-kinds";
import { getOrganization, listWorkspaces, requireAdmin, requireUser, setActiveWorkspace } from "@/lib/workspace";

export type WorkspaceState = { status: "idle" } | { status: "error"; message: string };

function validZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Step 2: your name and (optionally) your role. */
export async function saveAboutYou(_prev: WorkspaceState, formData: FormData): Promise<WorkspaceState> {
  await requireUser();
  const name = String(formData.get("your_name") || "")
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
    console.error("[onboarding] about you:", error.message);
    return { status: "error", message: "Couldn't save that. Try again." };
  }
  redirect("/onboarding/details");
}

/**
 * Step 3: the workspace. Creates it the first time (or a new one from the account screen),
 * otherwise saves changes — the same form is used from Settings → Edit workspace.
 */
export async function saveWorkspace(_prev: WorkspaceState, formData: FormData): Promise<WorkspaceState> {
  const user = await requireUser();
  const another = formData.get("another") === "1";
  const existing = another ? null : await getOrganization(user.id);

  const name = String(formData.get("name") || "").trim();
  const kind = String(formData.get("kind") || "");
  const kindOther = String(formData.get("kind_other") || "").trim();
  const parent = String(formData.get("parent") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const tz = String(formData.get("timezone") || "");
  const timezone = tz && validZone(tz) ? tz : "Africa/Lagos";

  if (!name) return { status: "error", message: "Give your workspace a name." };
  if (name.length > 120) return { status: "error", message: "The name can be at most 120 characters." };
  if (!ORG_KIND_VALUES.includes(kind))
    return { status: "error", message: "Pick what your organization specializes in." };
  if (kind === "other" && !kindOther) return { status: "error", message: "Tell us in a few words what you do." };
  if (kindOther.length > 60) return { status: "error", message: "Keep that under 60 characters." };
  if (parent.length > 160) return { status: "error", message: "Keep the organization name under 160 characters." };
  if (description.length > 280) return { status: "error", message: "Keep the description under 280 characters." };
  const kind_other = kind === "other" ? kindOther : null;

  if (!existing) {
    const full = await workspaceBlocked(user.id);
    if (full) return { status: "error", message: full };
    const supabase = await createClient();
    const { data: orgId, error } = await supabase.rpc("create_organization", {
      p_name: name,
      p_parent_organization: parent,
      p_kind: kind,
      p_description: description,
      p_timezone: timezone,
    });
    if (error) {
      console.error("[onboarding] create workspace:", error.message);
      return { status: "error", message: "Couldn't create the workspace. Try again." };
    }
    if (orgId) {
      await createAdminClient().from("organizations").update({ kind_other, onboarded_at: null }).eq("id", orgId);
      await setActiveWorkspace(orgId as string); // the new workspace becomes the one you're in
    }
    redirect("/onboarding/icon");
  }

  const { org } = await requireAdmin();
  const { error } = await createAdminClient()
    .from("organizations")
    .update({
      name,
      kind,
      kind_other,
      parent_organization: parent || null,
      description: description || null,
      timezone,
    })
    .eq("id", org.id);
  if (error) {
    console.error("[onboarding] save workspace:", error.message);
    return { status: "error", message: "Couldn't save that. Try again." };
  }
  revalidatePath("/", "layout");
  const back = String(formData.get("return_to") || "");
  // only our own pages, never another site
  const safeBack = back === "/account" || back === "/settings" ? back : "/settings";
  redirect(org.onboarded_at ? `${safeBack}?saved=workspace` : "/onboarding/icon");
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
    return { ok: false, message: plainMessage(err, "Couldn't save the picture. Try again.") };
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

/** Removes every file in one storage folder (best effort, in pages of 100). */
async function emptyFolder(prefix: string) {
  const storage = createAdminClient().storage.from("media");
  for (let round = 0; round < 50; round++) {
    const { data } = await storage.list(prefix, { limit: 100 });
    const files = (data ?? []).filter((f) => f.id).map((f) => `${prefix}/${f.name}`);
    if (files.length === 0) return;
    await storage.remove(files);
  }
}

/**
 * Admins only: permanently deletes the current workspace. The database removes its posts, accounts,
 * events, team and invites with it; we also clear its files. Can't be undone.
 */
export async function deleteWorkspace(formData: FormData) {
  const user = await requireUser();
  const orgId = String(formData.get("org_id") || "");
  // Only an admin of that workspace may delete it.
  const mine = await listWorkspaces(user.id);
  const target = mine.find((w) => w.id === orgId);
  if (!target || target.role !== "admin") redirect("/account?error=delete");
  const current = await getOrganization(user.id);

  const admin = createAdminClient();
  const { error } = await admin.from("organizations").delete().eq("id", target.id);
  if (error) redirect("/account?error=delete");

  // Files are cleaned up after the data is gone; a leftover file is harmless.
  await Promise.allSettled([
    admin.storage.from("media").remove([`logos/${target.id}.jpg`]),
    emptyFolder(target.id),
    emptyFolder(`originals/${target.id}`),
    emptyFolder(`videos/${target.id}`),
  ]);

  revalidatePath("/", "layout");
  const deletedName = encodeURIComponent(target.name);
  if (current?.id !== target.id) redirect(`/account?deleted=${deletedName}`);
  const remaining = await listWorkspaces(user.id);
  if (remaining.length > 0) {
    await setActiveWorkspace(remaining[0].id);
    redirect(`/home?deleted=${deletedName}`);
  }
  redirect("/onboarding/details");
}
