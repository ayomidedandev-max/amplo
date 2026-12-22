// One place for how each platform is named and shown.
export type Platform = "instagram" | "linkedin" | "tiktok" | "facebook";

export const PLATFORM_NAME: Record<string, string> = {
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  facebook: "Facebook",
};

/** The account as shown on its own: "@handle" for Instagram, the person's name for LinkedIn and TikTok. */
export const accountHandle = (platform: string, username: string | null) =>
  platform === "instagram" ? `@${username ?? ""}` : (username ?? "");

/** The account with its platform, for lists of mixed accounts: "@lsa_unilag", "Ayomide (LinkedIn)". */
export const accountLabel = (platform: string, username: string | null) =>
  platform === "instagram" ? `@${username ?? ""}` : `${username ?? ""} (${PLATFORM_NAME[platform] ?? platform})`;

/** Second line under an account name. */
export const accountKind = (platform: string) =>
  platform === "linkedin"
    ? "LinkedIn profile"
    : platform === "facebook"
      ? "Facebook Page"
      : (PLATFORM_NAME[platform] ?? platform);

export const connectHref = (platform: string) =>
  platform === "linkedin"
    ? "/api/auth/linkedin/login"
    : platform === "tiktok"
      ? "/api/auth/tiktok/login"
      : platform === "facebook"
        ? "/api/auth/meta/login?for=facebook"
        : "/api/auth/meta/login";
