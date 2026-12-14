"use server";

import { decrypt } from "@/lib/crypto";
import { prepareForInstagram, storePublicJpeg } from "@/lib/media";
import { MetaError, publishImage } from "@/lib/meta";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";

export type PublishResult = { username: string; ok: boolean; permalink?: string | null; error?: string };
export type ComposeState =
  | { status: "idle" }
  | { status: "done"; results: PublishResult[]; cropped: boolean }
  | { status: "error"; message: string };

export async function publishNow(_prev: ComposeState, formData: FormData): Promise<ComposeState> {
  const { user, org } = await requireWorkspace();

  const accountIds = formData.getAll("accounts").map(String).filter(Boolean);
  const photo = formData.get("photo");
  const hashtags = String(formData.get("hashtags") || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
  let caption = String(formData.get("caption") || "").trim();
  if (hashtags.length) caption = `${caption}\n\n${hashtags.join(" ")}`.trim();

  if (accountIds.length === 0) return { status: "error", message: "Choose at least one account to post to." };
  if (!(photo instanceof File) || photo.size === 0) return { status: "error", message: "Add a photo. Instagram posts need one." };
  if (caption.length > 2200) return { status: "error", message: "Instagram captions can be at most 2,200 characters, hashtags included." };
  if (hashtags.length > 30) return { status: "error", message: "Instagram allows at most 30 hashtags." };

  const admin = createAdminClient();
  const { data: accounts, error: accErr } = await admin
    .from("social_accounts")
    .select("id, external_id, username, access_token_encrypted, status")
    .eq("organization_id", org.id)
    .in("id", accountIds);
  if (accErr) return { status: "error", message: accErr.message };
  if (!accounts || accounts.length !== accountIds.length) {
    return { status: "error", message: "One of those accounts isn't connected to this workspace any more." };
  }

  // 1. Prepare and store the photo.
  let prepared;
  let stored;
  try {
    prepared = await prepareForInstagram(photo);
    stored = await storePublicJpeg(org.id, prepared.buffer);
  } catch (err) {
    return { status: "error", message: err instanceof Error ? err.message : "Couldn't process that photo." };
  }

  // 2. Record the post (as the signed-in person, so RLS checks they belong to this workspace).
  const supabase = await createClient();
  const { data: post, error: postErr } = await supabase
    .from("posts")
    .insert({ organization_id: org.id, created_by: user.id, caption, status: "publishing" })
    .select("id")
    .single();
  if (postErr || !post) return { status: "error", message: postErr?.message ?? "Couldn't save the post." };

  await admin.from("media").insert({
    organization_id: org.id,
    post_id: post.id,
    storage_path: stored.path,
    public_url: stored.publicUrl,
    mime_type: "image/jpeg",
    width: prepared.width,
    height: prepared.height,
    bytes: prepared.buffer.length,
    created_by: user.id,
  });

  // 3. Publish to each account and record what happened.
  const results: PublishResult[] = [];
  for (const account of accounts) {
    const { data: variant } = await admin
      .from("post_variants")
      .insert({ post_id: post.id, social_account_id: account.id, status: "publishing" })
      .select("id")
      .single();
    try {
      const out = await publishImage({
        accessToken: decrypt(account.access_token_encrypted),
        igUserId: account.external_id,
        imageUrl: stored.publicUrl,
        caption,
      });
      results.push({ username: account.username ?? "", ok: true, permalink: out.permalink });
      if (variant) {
        await admin
          .from("post_variants")
          .update({ status: "published", external_media_id: out.mediaId, permalink: out.permalink, published_at: new Date().toISOString() })
          .eq("id", variant.id);
        await admin.from("publish_attempts").insert({ post_variant_id: variant.id, ok: true });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Publish failed", err instanceof MetaError ? err.details : err);
      results.push({ username: account.username ?? "", ok: false, error: message });
      if (variant) {
        await admin.from("post_variants").update({ status: "failed", error: message }).eq("id", variant.id);
        await admin.from("publish_attempts").insert({
          post_variant_id: variant.id,
          ok: false,
          error: err instanceof MetaError ? (err.details as object) ?? { message } : { message },
        });
      }
    }
  }

  const okCount = results.filter((r) => r.ok).length;
  const status = okCount === results.length ? "published" : okCount === 0 ? "failed" : "partially_published";
  await admin
    .from("posts")
    .update({ status, published_at: okCount ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq("id", post.id);

  return { status: "done", results, cropped: prepared.cropped };
}
