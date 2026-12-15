// TikTok access tokens last ~24 hours. Before each use, refresh it if it's about to run out.
import "server-only";
import { decrypt, encrypt } from "@/lib/crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshTikTokToken, TikTokError } from "@/lib/tiktok";

export async function tiktokAccessToken(account: {
  id: string;
  access_token_encrypted: string;
  token_expires_at: string | null;
}): Promise<string> {
  const soon = Date.now() + 10 * 60 * 1000;
  if (account.token_expires_at && new Date(account.token_expires_at).getTime() > soon)
    return decrypt(account.access_token_encrypted);
  const admin = createAdminClient();
  const { data } = await admin.from("social_accounts").select("refresh_token_encrypted").eq("id", account.id).single();
  if (!data?.refresh_token_encrypted)
    throw new TikTokError("TikTok login expired. Reconnect TikTok in Settings.", "access_token_invalid");
  const t = await refreshTikTokToken(decrypt(data.refresh_token_encrypted));
  await admin
    .from("social_accounts")
    .update({
      access_token_encrypted: encrypt(t.access_token),
      token_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
      refresh_token_encrypted: encrypt(t.refresh_token),
      refresh_expires_at: new Date(Date.now() + t.refresh_expires_in * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", account.id);
  return t.access_token;
}
