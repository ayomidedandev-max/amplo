"use server";

import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { status: "idle" } | { status: "sent"; email: string } | { status: "error"; message: string };

export async function sendSignInLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }
  const next = safeNext(String(formData.get("next") || ""));
  const redirectTo = new URL("/auth/callback", config.appUrl);
  if (next) redirectTo.searchParams.set("next", next);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo.toString(), shouldCreateUser: true },
  });
  if (error) {
    const message = /rate limit/i.test(error.message)
      ? "Too many sign-in emails in a short time. Wait a few minutes and try again."
      : "Couldn't send the email. Check the address and try again, or continue with Google.";
    console.error("[login] email link:", error.message);
    return { status: "error", message };
  }
  return { status: "sent", email };
}

/** Only allow returning to a page on this site (never another website). */
function safeNext(next: string): string | null {
  return next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : null;
}
