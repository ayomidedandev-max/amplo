// "Continue with Google": hands the person to Google's sign-in, which returns to /auth/callback.
import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next");
  const redirectTo = new URL("/auth/callback", config.appUrl);
  if (next && next.startsWith("/") && !next.startsWith("//")) redirectTo.searchParams.set("next", next);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectTo.toString(),
      // Always let people pick which Google account to use.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    const message = "Google sign-in isn't available right now. Use your email instead.";
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(message)}`, config.appUrl));
  }
  return NextResponse.redirect(data.url);
}
