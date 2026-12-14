# Stack

Write once, post everywhere — social media scheduling for student associations.

This first version is a **proof of concept**: connect an Instagram professional account through Meta's
Instagram API with Unified Login, then publish an image post from our own app.

## How it works

Next.js app on Vercel, Supabase for the database, sign-in and photo storage, Meta's Instagram API for publishing.

| Path | What it does |
| --- | --- |
| `/` | Landing page (or setup checklist if settings are missing) |
| `/login`, `/auth/callback` | Email sign-in link (no passwords) |
| `/onboarding`, `/onboarding/connect` | Create a workspace, then connect Instagram |
| `/home` | Recent posts and connected accounts |
| `/compose` | Upload a photo, write a caption and hashtags, post now |
| `/api/auth/meta/*` | Instagram connection (Unified Login); tokens are encrypted and stored per workspace |
| `/api/webhooks/meta` | Meta webhook verification and events |

Database schema: `supabase/migrations/`. Migrations run automatically before each build (`scripts/migrate.mjs`),
using `POSTGRES_URL` from the Supabase integration. Row Level Security keeps each workspace's data private;
access tokens are never readable from the browser.

## Deploy and connect

1. Import this repo into Vercel and deploy once. Note the address, e.g. `https://stack-abc.vercel.app`.
2. In Vercel → Settings → Environment Variables, add every value in `.env.example`, then redeploy.
3. In the Meta App Dashboard → Use cases → Manage messaging & content on Instagram → Customize →
   API setup with Unified login:
   - Create a configuration with `instagram_basic` and `instagram_content_publish` (remove ad permissions).
   - Redirect URL: `https://<your-address>/api/auth/meta/callback`
   - Webhook callback URL: `https://<your-address>/api/webhooks/meta`, verify token = `META_WEBHOOK_VERIFY_TOKEN`
   - Copy the configuration ID into `META_CONFIG_ID` and redeploy.
4. Open the site, click **Connect Instagram**, log in with the tester account, then publish.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

Meta only redirects to HTTPS addresses, so the login flow is easiest to test on the Vercel deployment.
