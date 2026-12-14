// Central place for every setting the app reads from environment variables.
// Values are read lazily so a missing variable only fails the request that needs it.

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Add it in Vercel → Project → Settings → Environment Variables (see .env.example).`,
    );
  }
  return value;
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
  get webhookVerifyToken() {
    return required("META_WEBHOOK_VERIFY_TOKEN");
  },
  get sessionSecret() {
    return required("SESSION_SECRET");
  },
  get graphVersion() {
    return process.env.META_GRAPH_VERSION || "v26.0";
  },
  get redirectUri() {
    return `${this.appUrl}/api/auth/meta/callback`;
  },
};

/** Lists which required variables are missing, for the setup checklist on the home page. */
export function missingEnv(): string[] {
  return [
    "APP_URL",
    "META_APP_ID",
    "META_APP_SECRET",
    "META_CONFIG_ID",
    "META_WEBHOOK_VERIFY_TOKEN",
    "SESSION_SECRET",
  ].filter((name) => !process.env[name]);
}
