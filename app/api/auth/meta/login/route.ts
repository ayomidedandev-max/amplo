// Step 1 of connecting Instagram: send the person to Meta's login popup.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { buildLoginUrl } from "@/lib/meta";
import { requireAdmin } from "@/lib/workspace";

export async function GET() {
  // Only workspace admins can connect accounts.
  await requireAdmin();
  // A random "state" value protects against forged login callbacks.
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildLoginUrl(state));
  res.cookies.set("stack_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
