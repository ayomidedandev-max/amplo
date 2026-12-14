// The sign-in email link lands here. We swap its one-time code for a session cookie.
import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const failed = (message: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(message)}`, config.appUrl));

  const linkError = params.get("error_description");
  if (linkError) return failed(linkError);
  if (!code) return failed("That sign-in link is incomplete. Request a new one.");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return failed(
      "That sign-in link has expired or was opened in a different browser. Request a new one and open it in this browser.",
    );
  }
  const next = params.get("next");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/home";
  return NextResponse.redirect(new URL(safe, config.appUrl));
}
