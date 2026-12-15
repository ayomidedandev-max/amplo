// Step 2 of connecting Instagram: Meta sends the person back here with a one-time code.
// We swap it for a token, then save each Instagram account to the workspace (token encrypted).
import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { encrypt } from "@/lib/crypto";
import { exchangeCode, getInstagramAccounts, MetaError } from "@/lib/meta";
import { afterConnect } from "@/lib/onboarding";
import { saveAvatar } from "@/lib/avatars";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/workspace";

function go(path: string, params: Record<string, string> = {}) {
  const url = new URL(path, config.appUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = NextResponse.redirect(url);
  res.cookies.delete("stack_oauth_state");
  return res;
}

export async function GET(request: NextRequest) {
  const { user, org } = await requireAdmin();
  const params = request.nextUrl.searchParams;
  const fail = (message: string) => go("/onboarding/connect", { error: message });

  const metaError = params.get("error_description") || params.get("error");
  if (metaError) return fail(metaError);
  const code = params.get("code");
  const state = params.get("state");
  if (!code) return fail("Meta did not send a login code. Please try again.");
  if (!state || state !== request.cookies.get("stack_oauth_state")?.value) {
    return fail("The login session expired or didn't match. Please try connecting again.");
  }

  try {
    const { accessToken, expiresAt } = await exchangeCode(code);
    const accounts = await getInstagramAccounts(accessToken);
    if (accounts.length === 0) {
      return fail(
        "No Instagram professional account was shared. Check it's a Business or Creator account and that you ticked it during login.",
      );
    }
    const admin = createAdminClient();
    const { error } = await admin.from("social_accounts").upsert(
      accounts.map((a) => ({
        organization_id: org.id,
        platform: "instagram",
        external_id: a.id,
        username: a.username,
        access_token_encrypted: encrypt(accessToken),
        token_expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        status: "connected",
        connected_by: user.id,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "organization_id,platform,external_id" },
    );
    if (error) throw error;
    const { data: saved } = await admin
      .from("social_accounts")
      .select("id, external_id")
      .eq("organization_id", org.id)
      .eq("platform", "instagram")
      .in(
        "external_id",
        accounts.map((a) => a.id),
      );
    await Promise.all(
      (saved ?? []).map((row) =>
        saveAvatar(row.id, accounts.find((a) => a.id === row.external_id)?.profile_picture_url),
      ),
    );
    return go(await afterConnect(org.id), { connected: accounts.map((a) => "@" + a.username).join(", ") });
  } catch (err) {
    console.error("Meta callback failed", err instanceof MetaError ? err.details : err);
    return fail(`Could not finish connecting: ${err instanceof Error ? err.message : "unknown error"}`);
  }
}
