"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ReviewState = { status: "idle" } | { status: "error"; message: string };

/**
 * Password sign-in for app reviewers (Meta, TikTok, LinkedIn), who can't receive our sign-in emails.
 * Only works for accounts that have a password, which you create by hand in Supabase.
 */
export async function reviewerSignIn(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  if (!email || !password) return { status: "error", message: "Enter the email and password you were given." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { status: "error", message: "That email and password don't match a reviewer account." };
  redirect("/home");
}
