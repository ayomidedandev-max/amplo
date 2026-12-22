// Step 2 of connecting LinkedIn: swap the one-time code for a token and save the profile (token encrypted).
import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { encrypt } from "@/lib/crypto";
import { exchangeLinkedInCode, getLinkedInProfile, LinkedInError } from "@/lib/linkedin";
import { saveAvatar } from "@/lib/avatars";
import { accountsBlocked } from "@/lib/limits";
import { afterConnect } from "@/lib/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/workspace";

function go(path: string, params: Record<string, string> = {}) {
  const url = new URL(path, config.appUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = NextResponse.redirect(url);
  res.cookies.delete("stack_li_state");
  return res;
}

export async function GET(request: NextRequest) {
  const { user, org } = await requireAdmin();
  const params = request.nextUrl.searchParams;
  const fail = (message: string) => go("/onboarding/connect", { error: message });

  const liError = params.get("error_description") || params.get("error");
  if (liError)
    return fail(
      liError === "user_cancelled_login" || liError === "user_cancelled_authorize"
        ? "LinkedIn connection was cancelled."
        : liError,
    );
  const code = params.get("code");
  const state = params.get("state");
  if (!code) return fail("LinkedIn did not send a login code. Please try again.");
  if (!state || state !== request.cookies.get("stack_li_state")?.value)
    return fail("The login session expired or didn't match. Please try connecting again.");

  try {
    const { accessToken, expiresAt } = await exchangeLinkedInCode(code);
    const profile = await getLinkedInProfile(accessToken);
    const full = await accountsBlocked(org.id, "linkedin", [profile.id]);
    if (full) return fail(full);
    const { data: saved, error } = await createAdminClient()
      .from("social_accounts")
      .upsert(
        {
          organization_id: org.id,
          platform: "linkedin",
          external_id: profile.id,
          username: profile.name,
          access_token_encrypted: encrypt(accessToken),
          token_expires_at: expiresAt.toISOString(),
          status: "connected",
          connected_by: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id,platform,external_id" },
      )
      .select("id")
      .single();
    if (error) throw error;
    if (saved) await saveAvatar(saved.id, profile.picture);
    return go(await afterConnect(org.id), { connected: `${profile.name} on LinkedIn` });
  } catch (err) {
    console.error("LinkedIn callback failed", err instanceof LinkedInError ? err.details : err);
    return fail(`Could not finish connecting LinkedIn: ${err instanceof Error ? err.message : "unknown error"}`);
  }
}
