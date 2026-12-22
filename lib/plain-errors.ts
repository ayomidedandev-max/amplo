// Turns whatever a platform (or our own code) throws into words anyone can act on.
// The full original is always kept in the logs and in publish_attempts, never shown to people.
import { PLATFORM_NAME } from "./platforms";

type Thrown = {
  message?: string;
  /** Set when `message` is the platform's own text rather than ours. */
  raw?: boolean;
  status?: number;
  code?: string;
  details?: { error?: { code?: number; error_subcode?: number } };
};

const nameOf = (platform: string) => PLATFORM_NAME[platform] ?? "The platform";

/** Text only a developer would understand. */
const TECHNICAL =
  /unsupported|method type|HTTP \d|fetch failed|\bECONN|ETIMEDOUT|\bsocket\b|\bJSON\b|\bundefined\b|\bnull\b|\btoken\b|\bparam|constraint|\bcolumn\b|\brelation\b|row-level|environment|\bAPI\b|[{}<>_]/i;

/** Our own messages pass through; anything technical or from outside becomes `fallback`. */
export function plainMessage(err: unknown, fallback: string): string {
  const e = err as Thrown | null;
  if (!(err instanceof Error) || e?.raw || err.name === "TypeError" || TECHNICAL.test(err.message)) return fallback;
  return err.message || fallback;
}

/** Why an account couldn't be connected, and what to do next. */
export function connectProblem(platform: string, err: unknown): string {
  const name = nameOf(platform);
  const tryNext =
    platform === "instagram"
      ? "Instagram didn't let us connect. Check that your account is Business or Creator, then try again."
      : platform === "facebook"
        ? "Facebook didn't let us connect. Check that you can post on the Page, then try again."
        : `${name} didn't let us connect. Wait a minute, then try again.`;
  return plainMessage(err, tryNext);
}

/** The person came back from a platform's login without connecting. `reason` is the platform's error code. */
export function loginStopped(platform: string, reason: string | null): string {
  const name = nameOf(platform);
  return reason && /denied|cancel/i.test(reason)
    ? `You cancelled the ${name} connection. Nothing was changed.`
    : connectProblem(platform, null);
}

/** Why a post didn't go out, and what to do next. */
export function publishProblem(platform: string, err: unknown): string {
  const name = nameOf(platform);
  const e = (err ?? {}) as Thrown;
  const fallback = `${name} didn't accept this post. Check the caption and the photo or video, then try again.`;
  if (!e.raw) return plainMessage(err, `Something went wrong while posting to ${name}. Try again in a few minutes.`);

  if (platform === "instagram" || platform === "facebook") {
    const { code, error_subcode: sub } = e.details?.error ?? {};
    if (code === 190) return `The ${name} login expired. Reconnect it in Settings, then try again.`;
    if (code === 10 || (code && code >= 200 && code <= 299))
      return `${name} says we're not allowed to post to this account. Reconnect it in Settings and leave every box ticked.`;
    if (sub === 2207042 || code === 9)
      return `This account has reached ${name}'s daily posting limit. Try again tomorrow.`;
    if (code && [4, 17, 32, 613].includes(code)) return `${name} is limiting posts right now. Try again in an hour.`;
    if (sub === 2207010) return "The caption is too long for Instagram. Shorten it, then try again.";
    if (sub === 2207009) return "Instagram doesn't support that photo shape. Crop it, then try again.";
    if (sub === 2207004) return "That photo is too large for Instagram. Use a smaller one, then try again.";
    if (sub === 2207026) return "Instagram doesn't support that video type. Use an MP4 or MOV, then try again.";
    if (sub === 2207050)
      return "Instagram has restricted this account. Open the Instagram app to fix it, then try again.";
    if (sub === 2207051) return "Instagram blocked this post as possible spam. Wait a while, then try again.";
    if (code === 1 || code === 2) return `${name} is having trouble right now. Try again in a few minutes.`;
    return fallback;
  }
  if (e.status === 429) return `This account has reached ${name}'s posting limit. Try again tomorrow.`;
  if (e.status === 403)
    return `${name} says we're not allowed to post to this account. Reconnect it in Settings, then try again.`;
  if (e.status && e.status >= 500) return `${name} is having trouble right now. Try again in a few minutes.`;
  if (e.code === "access_token_invalid" || e.code === "invalid_grant")
    return `The ${name} login expired. Reconnect it in Settings, then try again.`;
  return fallback;
}
