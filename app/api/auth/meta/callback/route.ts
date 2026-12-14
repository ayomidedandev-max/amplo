// Step 2 of connecting Instagram: Meta sends the person back here with a one-time code.

import { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { exchangeCode, getInstagramAccounts, MetaError } from "@/lib/meta";
import { saveSession } from "@/lib/session";

function backHome(params: Record<string, string>) {
  const url = new URL("/", config.appUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = NextResponse.redirect(url);
  res.cookies.delete("stack_oauth_state");
  return res;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const metaError = params.get("error_description") || params.get("error");
  if (metaError) return backHome({ error: metaError });

  const code = params.get("code");
  const state = params.get("state");
  const expectedState = request.cookies.get("stack_oauth_state")?.value;
  if (!code) return backHome({ error: "Meta did not send a login code." });
  if (!state || state !== expectedState) {
    return backHome({ error: "The login session expired or didn't match. Please try connecting again." });
  }

  try {
    const { accessToken, expiresAt } = await exchangeCode(code);
    const accounts = await getInstagramAccounts(accessToken);
    await saveSession({ accessToken, expiresAt, accounts, connectedAt: Date.now() });
    if (accounts.length === 0) {
      return backHome({
        error:
          "Connected, but no Instagram professional account was shared. Check the account is a Business or Creator account and that you selected it during login.",
      });
    }
    return backHome({ connected: "1" });
  } catch (err) {
    console.error("Meta callback failed", err instanceof MetaError ? err.details : err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return backHome({ error: `Could not finish connecting: ${message}` });
  }
}
