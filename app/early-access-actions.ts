"use server";

import { EARLY_ACCESS_PLATFORMS } from "@/lib/early-access";
import { createAdminClient } from "@/lib/supabase/admin";

export type EarlyAccessState = { status: "idle" } | { status: "done" } | { status: "error"; message: string };

const HOURLY_LIMIT = 200; // stops a script from filling the list

/** Saves someone who asked for early access on the website. */
export async function joinEarlyAccess(_prev: EarlyAccessState, formData: FormData): Promise<EarlyAccessState> {
  // People never see this box; form-filling bots do. Say thanks and save nothing.
  if (String(formData.get("website") || "")) return { status: "done" };

  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { status: "error", message: "Enter a valid email address." };
  const known = EARLY_ACCESS_PLATFORMS.map((p) => p.id as string);
  const platforms = [...new Set(formData.getAll("platforms").map(String))].filter((p) => known.includes(p));
  if (!platforms.length) return { status: "error", message: "Pick at least one platform." };
  const organization =
    String(formData.get("organization") || "")
      .trim()
      .slice(0, 120) || null;

  try {
    const db = createAdminClient();
    const { count, error: countError } = await db
      .from("early_access")
      .select("id", { count: "exact", head: true })
      .gt("created_at", new Date(Date.now() - 3600_000).toISOString());
    if (countError) throw countError;
    if ((count ?? 0) >= HOURLY_LIMIT)
      return { status: "error", message: "Lots of people are joining right now. Try again in an hour." };
    // Already on the list: keep what's there and give the same answer, so nobody can test who has joined.
    const { error } = await db
      .from("early_access")
      .upsert({ email, organization, platforms }, { onConflict: "email", ignoreDuplicates: true });
    if (error) throw error;
    return { status: "done" };
  } catch (err) {
    console.error("[early-access]", err);
    return { status: "error", message: "That didn't save. Check your connection and try again." };
  }
}
