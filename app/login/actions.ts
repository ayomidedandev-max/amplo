"use server";

import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { status: "idle" } | { status: "sent"; email: string } | { status: "error"; message: string };

export async function sendSignInLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${config.appUrl}/auth/callback`, shouldCreateUser: true },
  });
  if (error) {
    const message = /rate limit/i.test(error.message)
      ? "Too many sign-in emails in a short time. Wait a few minutes and try again."
      : `Couldn't send the email: ${error.message}`;
    return { status: "error", message };
  }
  return { status: "sent", email };
}
