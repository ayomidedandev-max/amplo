"use server";

import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export type AuthState =
  | { status: "idle" }
  | { status: "error"; message: string; unconfirmed?: string }
  | { status: "check-email"; email: string }
  | { status: "resent"; email: string };

const MIN = 8;
const cleanEmail = (v: FormDataEntryValue | null) =>
  String(v || "")
    .trim()
    .toLowerCase();
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
/** Only allow returning to a page on this site (never another website). */
const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : null);
const callback = (next?: string | null) => {
  const u = new URL("/auth/callback", config.appUrl);
  if (next) u.searchParams.set("next", next);
  return u.toString();
};
const friendly = (msg: string) =>
  /rate limit/i.test(msg)
    ? "Too many emails in a short time. Wait a few minutes and try again."
    : /network|fetch/i.test(msg)
      ? "We couldn't reach the server. Check your connection and try again."
      : msg;

export async function signInWithPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = cleanEmail(formData.get("email"));
  const password = String(formData.get("password") || "");
  if (!validEmail(email)) return { status: "error", message: "Enter a valid email address." };
  if (!password) return { status: "error", message: "Enter your password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/not confirmed/i.test(error.message))
      return {
        status: "error",
        message: "Confirm your email first. We sent you a link when you created your account.",
        unconfirmed: email,
      };
    if (/invalid login credentials/i.test(error.message))
      return { status: "error", message: "That email and password don't match. Check them, or reset your password." };
    return { status: "error", message: friendly(error.message) };
  }
  redirect(safeNext(String(formData.get("next") || "")) ?? "/home");
}

export async function signUpWithPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = cleanEmail(formData.get("email"));
  const password = String(formData.get("password") || "");
  const next = safeNext(String(formData.get("next") || ""));
  if (!validEmail(email)) return { status: "error", message: "Enter a valid email address." };
  if (password.length < MIN) return { status: "error", message: `Use at least ${MIN} characters for your password.` };
  if (password.toLowerCase().includes(email.split("@")[0]) && email.split("@")[0].length > 3)
    return { status: "error", message: "Don't use your email name in your password." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: callback(next ?? "/onboarding"), data: { has_password: true } },
  });
  if (error) {
    if (/already registered|already exists/i.test(error.message))
      return { status: "error", message: "That email already has an account. Sign in instead." };
    if (/password/i.test(error.message)) return { status: "error", message: error.message };
    return { status: "error", message: friendly(error.message) };
  }
  // Supabase hides whether an email is taken: a known address comes back with no identities.
  if (data.user && (data.user.identities ?? []).length === 0)
    return { status: "error", message: "That email already has an account. Sign in, or reset your password." };
  if (data.session) redirect(next ?? "/onboarding"); // email confirmation is off
  return { status: "check-email", email };
}

export async function resendConfirmation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = cleanEmail(formData.get("email"));
  if (!validEmail(email)) return { status: "error", message: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: callback(safeNext(String(formData.get("next") || "")) ?? "/onboarding") },
  });
  if (error) return { status: "error", message: friendly(error.message) };
  return { status: "resent", email };
}

export async function sendPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = cleanEmail(formData.get("email"));
  if (!validEmail(email)) return { status: "error", message: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback("/login/reset") });
  if (error && /rate limit/i.test(error.message)) return { status: "error", message: friendly(error.message) };
  // Same answer whether or not the account exists, so nobody can test which emails are registered.
  return { status: "check-email", email };
}

/** Sets a new password for whoever is signed in (after a reset link, or from Account). */
export async function setNewPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") || "");
  if (password.length < MIN) return { status: "error", message: `Use at least ${MIN} characters for your password.` };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "error", message: "That reset link has expired. Ask for a new one." };
  const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
  if (error) {
    if (/different from the old/i.test(error.message))
      return { status: "error", message: "Pick a password you haven't used here before." };
    return { status: "error", message: friendly(error.message) };
  }
  redirect(String(formData.get("done") || "") === "account" ? "/account/edit?saved=password" : "/home?password=set");
}
