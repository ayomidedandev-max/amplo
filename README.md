# Stack

Write once, post everywhere — social media scheduling for student associations.

This first version is a **proof of concept**: connect an Instagram professional account through Meta's
Instagram API with Unified Login, then publish an image post from our own app.

## How it works

| Path | What it does |
| --- | --- |
| `/` | Setup checklist → Connect Instagram → publish a test post |
| `/api/auth/meta/login` | Sends the person to Meta's login popup |
| `/api/auth/meta/callback` | Receives the login code, swaps it for a token, saves it in an encrypted cookie |
| `/api/webhooks/meta` | Meta webhook verification (GET) and events (POST) |
| `/privacy`, `/data-deletion` | Draft pages Meta asks for |
| `public/test-post.jpg` | Default image for the test post |

Meta API code lives in `lib/meta.ts`. Settings come from environment variables (`.env.example`).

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
