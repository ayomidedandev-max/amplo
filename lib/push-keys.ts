// Web push needs a key pair (VAPID). Rather than another secret to manage, it's derived from SESSION_SECRET,
// so it stays the same across deploys. VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY override it if set.
import "server-only";
import { createECDH, createHash } from "node:crypto";
import { config } from "@/lib/config";

let cached: { publicKey: string; privateKey: string } | null = null;

export function vapidKeys() {
  if (cached) return cached;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cached = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return cached;
  }
  const priv = createHash("sha256").update(`stack-vapid-v1:${config.encryptionSecret}`).digest();
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(priv);
  cached = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: priv.toString("base64url") };
  return cached;
}
