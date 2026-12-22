// Step 2 of connecting Instagram or Facebook Pages: Meta sends the person back here with a one-time code.
// We swap it for a token, then save each account to the workspace (token encrypted).
import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { encrypt } from "@/lib/crypto";
import { getPages, longLivedToken } from "@/lib/facebook";
import { exchangeCode, getInstagramAccounts, MetaError } from "@/lib/meta";
import { accountsBlocked } from "@/lib/limits";
import { afterConnect } from "@/lib/onboarding";
import { saveAvatar } from "@/lib/avatars";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectProblem, loginStopped } from "@/lib/plain-errors";
import { accountHandle } from "@/lib/platforms";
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

  const asked = params.get("state")?.startsWith("fb-") ? "facebook" : "instagram";
  if (params.get("error")) {
    console.error("Meta login stopped", params.get("error"), params.get("error_description"));
    return fail(loginStopped(asked, params.get("error")));
  }
  const code = params.get("code");
  const state = params.get("state");
  if (!code) return fail(loginStopped(asked, null));
  if (!state || state !== request.cookies.get("stack_oauth_state")?.value) {
    return fail("That took a little too long, so we stopped to be safe. Try connecting again.");
  }

  try {
    const { accessToken, expiresAt } = await exchangeCode(code);
    const admin = createAdminClient();
    const pages = state.startsWith("fb-");
    const platform = pages ? "facebook" : "instagram";
    const accounts = pages
      ? (await getPages(await longLivedToken(accessToken))).map((p) => ({
          id: p.id,
          username: p.name,
          picture: p.picture,
          token: p.accessToken,
          expires: null, // Page tokens made from a long login don't run out on a date
        }))
      : (await getInstagramAccounts(accessToken)).map((a) => ({
          id: a.id,
          username: a.username,
          picture: a.profile_picture_url ?? null,
          token: accessToken,
          expires: expiresAt ? new Date(expiresAt).toISOString() : null,
        }));
    if (accounts.length === 0) {
      return fail(
        pages
          ? "No Facebook Page was shared. Check you can post on the Page, and that you ticked it during login."
          : "No Instagram professional account was shared. Check it's a Business or Creator account and that you ticked it during login.",
      );
    }
    const full = await accountsBlocked(
      org.id,
      platform,
      accounts.map((a) => a.id),
    );
    if (full) return fail(full);
    const { error } = await admin.from("social_accounts").upsert(
      accounts.map((a) => ({
        organization_id: org.id,
        platform,
        external_id: a.id,
        username: a.username,
        access_token_encrypted: encrypt(a.token),
        token_expires_at: a.expires,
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
      .eq("platform", platform)
      .in(
        "external_id",
        accounts.map((a) => a.id),
      );
    await Promise.all(
      (saved ?? []).map((row) => saveAvatar(row.id, accounts.find((a) => a.id === row.external_id)?.picture)),
    );
    return go(await afterConnect(org.id), {
      connected: accounts.map((a) => accountHandle(platform, a.username)).join(", "),
    });
  } catch (err) {
    console.error("Meta callback failed", err instanceof MetaError ? err.details : err);
    return fail(connectProblem(asked, err));
  }
}
