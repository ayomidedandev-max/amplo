"use server";

import { config } from "@/lib/config";
import { MetaError, publishImage } from "@/lib/meta";
import { getSession } from "@/lib/session";

export type PublishState =
  | { status: "idle" }
  | { status: "success"; permalink: string | null; mediaId: string }
  | { status: "error"; message: string };

export async function publishPost(_prev: PublishState, formData: FormData): Promise<PublishState> {
  const session = await getSession();
  if (!session) return { status: "error", message: "Connect an Instagram account first." };

  const igUserId = String(formData.get("account") || "");
  const caption = String(formData.get("caption") || "").trim();
  let imageUrl = String(formData.get("imageUrl") || "").trim();
  if (!imageUrl) imageUrl = `${config.appUrl}/test-post.jpg`;

  if (!session.accounts.some((a) => a.id === igUserId)) {
    return { status: "error", message: "Pick one of your connected Instagram accounts." };
  }
  if (!/^https:\/\//.test(imageUrl)) {
    return { status: "error", message: "The image link must start with https://" };
  }
  if (caption.length > 2200) {
    return { status: "error", message: "Instagram captions can be at most 2,200 characters." };
  }

  try {
    const result = await publishImage({ accessToken: session.accessToken, igUserId, imageUrl, caption });
    return { status: "success", ...result };
  } catch (err) {
    console.error("Publish failed", err instanceof MetaError ? err.details : err);
    return { status: "error", message: err instanceof Error ? err.message : "Unknown error" };
  }
}
