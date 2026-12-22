// Step 2 of connecting TikTok: swap the code for tokens (stored encrypted) and save the account.
import { APP_NAME } from "@/lib/brand";
import { NextRequest, NextResponse } from "next/server";
import { saveAvatar } from "@/lib/avatars";
import { config } from "@/lib/config";
import { encrypt } from "@/lib/crypto";
import { accountsBlocked } from "@/lib/limits";
import { afterConnect } from "@/lib/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";
import { exchangeTikTokCode, getTikTokProfile, TikTokError } from "@/lib/tiktok";
import { connectProblem, loginStopped } from "@/lib/plain-errors";
import { requireAdmin } from "@/lib/workspace";

function go(path: string, params: Record<string, string> = {}) {
  const url = new URL(path, config.appUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = NextResponse.redirect(url);
  res.cookies.delete("stack_tt_state");
  return res;
}

export async function GET(request: NextRequest) {
  const { user, org } = await requireAdmin();
  const params = request.nextUrl.searchParams;
  const fail = (message: string) => go("/onboarding/connect", { error: message });

  const ttError = params.get("error_description") || params.get("error");
  if (ttError) {
    console.error("tiktok login stopped", ttError);
    return fail(loginStopped("tiktok", params.get("error")));
  }
  const code = params.get("code");
  const state = params.get("state");
  if (!code) return fail(loginStopped("tiktok", null));
  if (!state || state !== request.cookies.get("stack_tt_state")?.value)
    return fail("That took a little too long, so we stopped to be safe. Try connecting again.");

  try {
    const t = await exchangeTikTokCode(code);
    const needed = ["video.publish", "user.info.basic"];
    const granted = t.scope.split(",");
    if (!needed.every((s) => granted.includes(s)))
      return fail(`${APP_NAME} needs permission to post. Connect TikTok again and leave every box ticked.`);
    const profile = await getTikTokProfile(t.access_token);
    const full = await accountsBlocked(org.id, "tiktok", [t.open_id]);
    if (full) return fail(full);
    const { data: saved, error } = await createAdminClient()
      .from("social_accounts")
      .upsert(
        {
          organization_id: org.id,
          platform: "tiktok",
          external_id: t.open_id,
          username: profile.name,
          access_token_encrypted: encrypt(t.access_token),
          token_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
          refresh_token_encrypted: encrypt(t.refresh_token),
          refresh_expires_at: new Date(Date.now() + t.refresh_expires_in * 1000).toISOString(),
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
    return go(await afterConnect(org.id), { connected: `${profile.name} on TikTok` });
  } catch (err) {
    console.error("TikTok callback failed", err instanceof TikTokError ? err.details : err);
    return fail(connectProblem("tiktok", err));
  }
}
