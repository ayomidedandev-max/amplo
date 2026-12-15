-- 0010: TikTok accounts and per-post TikTok settings.
alter table public.social_accounts drop constraint if exists social_accounts_platform_check;
alter table public.social_accounts add constraint social_accounts_platform_check
  check (platform in ('instagram', 'facebook', 'linkedin', 'tiktok'));

-- TikTok access tokens last a day; the refresh token (a year) gets a new one. Server-only, like the access token.
alter table public.social_accounts add column if not exists refresh_token_encrypted text;
alter table public.social_accounts add column if not exists refresh_expires_at timestamptz;

-- TikTok asks the poster to choose who can see the post and whether people can comment, duet and stitch.
alter table public.posts add column if not exists tiktok_settings jsonb;
