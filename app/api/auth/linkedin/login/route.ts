// Step 1 of connecting LinkedIn: send the person to LinkedIn's sign-in page.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { buildLinkedInLoginUrl } from "@/lib/linkedin";
import { requireAdmin } from "@/lib/workspace";

export async function GET() {
  await requireAdmin();
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildLinkedInLoginUrl(state));
  res.cookies.set("stack_li_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
