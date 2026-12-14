// A tiny encrypted-cookie session, good enough for this proof of concept.
// The real product will keep tokens encrypted in the database instead.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { config } from "./config";

const COOKIE_NAME = "stack_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type InstagramAccount = { id: string; username: string };

export type Session = {
  accessToken: string;
  expiresAt: number | null; // ms since epoch, or null if Meta didn't say
  accounts: InstagramAccount[];
  connectedAt: number;
};

function key(): Buffer {
  return createHash("sha256").update(config.sessionSecret).digest();
}

export function encrypt(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decrypt(payload: string): string | null {
  try {
    const raw = Buffer.from(payload, "base64url");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  if (!value) return null;
  const json = decrypt(value);
  if (!json) return null;
  try {
    return JSON.parse(json) as Session;
  } catch {
    return null;
  }
}

export async function saveSession(session: Session): Promise<void> {
  (await cookies()).set(COOKIE_NAME, encrypt(JSON.stringify(session)), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
