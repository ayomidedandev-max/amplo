// Step 2 of connecting LinkedIn: swap the one-time code for a token and save the profile (token encrypted).
import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { encrypt } from "@/lib/crypto";
import { exchangeLinkedInCode, getLinkedInProfile, LinkedInError } from "@/lib/linkedin";
import { saveAvatar } from "@/lib/avatars";
import { accountsBlocked } from "@/lib/limits";
import { afterConnect } from "@/lib/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectProblem, loginStopped } from "@/lib/plain-errors";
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
  if (liError) {
    console.error("linkedin login stopped", liError);
    return fail(loginStopped("linkedin", params.get("error")));
  }
  const code = params.get("code");
  const state = params.get("state");
  if (!code) return fail(loginStopped("linkedin", null));
  if (!state || state !== request.cookies.get("stack_li_state")?.value)
    return fail("That took a little too long, so we stopped to be safe. Try connecting again.");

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
    return fail(connectProblem("linkedin", err));
  }
}
