// Step 1 of connecting TikTok: send the person to TikTok's sign-in page.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { buildTikTokLoginUrl } from "@/lib/tiktok";
import { requireAdmin } from "@/lib/workspace";

export async function GET() {
  await requireAdmin();
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildTikTokLoginUrl(state));
  res.cookies.set("stack_tt_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
