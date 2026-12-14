// The timer in the database proves it's allowed to trigger publishing with this
// secret, derived from SESSION_SECRET so there's no extra setting to manage.
// scripts/migrate.mjs derives the same value when it sets up the timer.
import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "./config";

export function cronSecret(): string {
  return createHmac("sha256", config.encryptionSecret).update("stack-cron-v1").digest("hex");
}

export function isValidCronRequest(authorization: string | null): boolean {
  const expected = `Bearer ${cronSecret()}`;
  if (!authorization || authorization.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(authorization), Buffer.from(expected));
}
