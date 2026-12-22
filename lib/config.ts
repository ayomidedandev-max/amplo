// Central place for every setting the app reads from environment variables.
// Values are read lazily so a missing variable only fails the request that needs it.

function required(name: string, ...fallbacks: string[]): string {
  for (const key of [name, ...fallbacks]) {
    const value = process.env[key];
    if (value) return value;
  }
  throw new Error(
    `Missing environment variable ${name}. Add it in Vercel → Project → Environments → Production (see .env.example).`,
  );
}

export const config = {
  get appUrl() {
    return required("APP_URL").replace(/\/$/, "");
  },
  get metaAppId() {
    return required("META_APP_ID");
  },
  get metaAppSecret() {
    return required("META_APP_SECRET");
  },
  get metaConfigId() {
    return required("META_CONFIG_ID");
  },
  /** Second login configuration, for Facebook Pages. */
  get metaPagesConfigId() {
    return required("META_PAGES_CONFIG_ID");
  },
  get webhookVerifyToken() {
    return required("META_WEBHOOK_VERIFY_TOKEN");
  },
  /** Used to encrypt platform access tokens before they're stored. */
  get encryptionSecret() {
    return required("SESSION_SECRET");
  },
  get graphVersion() {
    return process.env.META_GRAPH_VERSION || "v26.0";
  },
  get linkedinClientId() {
    return required("LINKEDIN_CLIENT_ID");
  },
  get linkedinClientSecret() {
    return required("LINKEDIN_CLIENT_SECRET");
  },
  /** LinkedIn API version (YYYYMM). Versions retire after about a year; override with LINKEDIN_API_VERSION. */
  get linkedinVersion() {
    return process.env.LINKEDIN_API_VERSION || "202609";
  },
  get linkedinRedirectUri() {
    return `${this.appUrl}/api/auth/linkedin/callback`;
  },
  get tiktokClientKey() {
    return required("TIKTOK_CLIENT_KEY");
  },
  get tiktokClientSecret() {
    return required("TIKTOK_CLIENT_SECRET");
  },
  get tiktokRedirectUri() {
    return `${this.appUrl}/api/auth/tiktok/callback`;
  },
  get redirectUri() {
    return `${this.appUrl}/api/auth/meta/callback`;
  },
  // Supabase: the Vercel integration sets these automatically.
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
  },
  get supabasePublishableKey() {
    return required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_ANON_KEY",
    );
  },
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  },
};

const REQUIRED_GROUPS: [string, string[]][] = [
  ["APP_URL", []],
  ["META_APP_ID", []],
  ["META_APP_SECRET", []],
  ["META_CONFIG_ID", []],
  ["META_WEBHOOK_VERIFY_TOKEN", []],
  ["SESSION_SECRET", []],
  ["NEXT_PUBLIC_SUPABASE_URL", ["SUPABASE_URL"]],
  [
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ["SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY"],
  ],
  ["SUPABASE_SECRET_KEY", ["SUPABASE_SERVICE_ROLE_KEY"]],
];

/** Lists which required settings are missing, for the setup screen. */
export function missingEnv(): string[] {
  return REQUIRED_GROUPS.filter(([name, alts]) => ![name, ...alts].some((k) => process.env[k])).map(([n]) => n);
}

/**
 * Email + password sign-in replaces the emailed sign-in link once Amplo can send email to anyone
 * (custom SMTP on amplo.ng). Until PASSWORD_LOGIN=on is set in Vercel, the old login page stays.
 */
export const passwordLoginOn = () => process.env.PASSWORD_LOGIN === "on";

/** Facebook Pages can be connected once META_PAGES_CONFIG_ID is added in Vercel. Until then it shows as "Soon". */
export const facebookOn = () => !!process.env.META_PAGES_CONFIG_ID;

/**
 * AI captions work once ANTHROPIC_API_KEY is added in Vercel. Until then the AI button still shows,
 * but tapping it just says "coming soon".
 */
export const aiCaptionsOn = () => !!process.env.ANTHROPIC_API_KEY;
