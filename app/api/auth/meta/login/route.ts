// Step 1 of connecting Instagram (or, with ?for=facebook, Facebook Pages): send the person to Meta's login popup.
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { config, facebookOn } from "@/lib/config";
import { buildPagesLoginUrl } from "@/lib/facebook";
import { buildLoginUrl } from "@/lib/meta";
import { requireAdmin } from "@/lib/workspace";

export async function GET(request: NextRequest) {
  // Only workspace admins can connect accounts.
  await requireAdmin();
  const pages = request.nextUrl.searchParams.get("for") === "facebook";
  if (pages && !facebookOn()) {
    const url = new URL("/onboarding/connect", config.appUrl);
    url.searchParams.set("error", "Facebook Pages aren't switched on yet.");
    return NextResponse.redirect(url);
  }
  // A random "state" value protects against forged login callbacks.
  // The "fb-" start tells the callback which kind of account is being connected.
  const state = (pages ? "fb-" : "") + randomBytes(16).toString("hex");
  const res = NextResponse.redirect(pages ? buildPagesLoginUrl(state) : buildLoginUrl(state));
  res.cookies.set("stack_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
