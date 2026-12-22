// Profile pictures of connected accounts. Platforms' picture links expire, so we keep our own small copy.
import "server-only";
import sharp from "sharp";
import { decrypt } from "@/lib/crypto";
import { getPageProfile } from "@/lib/facebook";
import { getLinkedInProfile } from "@/lib/linkedin";
import { getInstagramProfile } from "@/lib/meta";
import { getTikTokProfile } from "@/lib/tiktok";
import { tiktokAccessToken } from "@/lib/tiktok-token";
import { createAdminClient } from "@/lib/supabase/admin";

/** Downloads a picture, makes a 160 px square JPEG and stores it for the account. Never throws. */
export async function saveAvatar(accountId: string, pictureUrl: string | null | undefined) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  try {
    if (!pictureUrl) {
      await admin.from("social_accounts").update({ profile_checked_at: now }).eq("id", accountId);
      return;
    }
    const res = await fetch(pictureUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const jpeg = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize(160, 160, { fit: "cover" })
      .jpeg({ quality: 85 })
      .toBuffer();
    const path = `avatars/${accountId}.jpg`;
    const { error } = await admin.storage
      .from("media")
      .upload(path, jpeg, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
    if (error) throw error;
    const url = `${admin.storage.from("media").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    await admin.from("social_accounts").update({ avatar_url: url, profile_checked_at: now }).eq("id", accountId);
  } catch (err) {
    console.error("avatar save failed", accountId, err);
    await admin.from("social_accounts").update({ profile_checked_at: now }).eq("id", accountId);
  }
}

/** Refreshes names and pictures for accounts not checked in the last 3 days (a few per run). */
export async function refreshProfiles(limit = 10) {
  const admin = createAdminClient();
  const stale = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  const { data: accounts } = await admin
    .from("social_accounts")
    .select("id, platform, external_id, access_token_encrypted, token_expires_at")
    .not("status", "in", "(disconnected,removed)")
    .or(`profile_checked_at.is.null,profile_checked_at.lt.${stale}`)
    .limit(limit);
  for (const a of accounts ?? []) {
    try {
      const token = decrypt(a.access_token_encrypted);
      if (a.platform === "instagram") {
        const p = await getInstagramProfile(a.external_id, token);
        if (p.username) await admin.from("social_accounts").update({ username: p.username }).eq("id", a.id);
        await saveAvatar(a.id, p.profile_picture_url);
      } else if (a.platform === "tiktok") {
        const p = await getTikTokProfile(
          await tiktokAccessToken({
            id: a.id,
            access_token_encrypted: a.access_token_encrypted,
            token_expires_at: a.token_expires_at,
          }),
        );
        await admin.from("social_accounts").update({ username: p.name }).eq("id", a.id);
        await saveAvatar(a.id, p.picture);
      } else if (a.platform === "facebook") {
        const p = await getPageProfile(a.external_id, token);
        if (p.name) await admin.from("social_accounts").update({ username: p.name }).eq("id", a.id);
        await saveAvatar(a.id, p.picture);
      } else if (a.platform === "linkedin") {
        const p = await getLinkedInProfile(token);
        await admin.from("social_accounts").update({ username: p.name }).eq("id", a.id);
        await saveAvatar(a.id, p.picture);
      }
    } catch (err) {
      console.error("profile refresh failed", a.id, err);
      await admin.from("social_accounts").update({ profile_checked_at: new Date().toISOString() }).eq("id", a.id);
    }
  }
}
