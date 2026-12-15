-- 0008: account profile pictures, video posts (Reels / Stories), workspace icons, onboarding steps.

-- Profile pictures for connected accounts (refreshed now and then; platform picture links expire).
alter table public.social_accounts add column if not exists avatar_url text;
alter table public.social_accounts add column if not exists profile_checked_at timestamptz;
drop view if exists public.social_account_summaries;
create view public.social_account_summaries with (security_invoker = true) as
  select id, organization_id, platform, external_id, username, token_expires_at, status, created_at, avatar_url
  from public.social_accounts;
grant select on public.social_account_summaries to authenticated;
grant select (avatar_url) on public.social_accounts to authenticated;

-- How a post appears: a normal feed post, a Reel (video) or a Story.
alter table public.posts add column if not exists format text not null default 'feed';
alter table public.posts drop constraint if exists posts_format_check;
alter table public.posts add constraint posts_format_check check (format in ('feed', 'reel', 'story'));

-- Videos: Instagram processes them for a while before they can go live, so a variant can wait in "processing".
alter table public.post_variants drop constraint if exists post_variants_status_check;
alter table public.post_variants add constraint post_variants_status_check
  check (status in ('pending', 'publishing', 'processing', 'published', 'failed'));
alter table public.post_variants add column if not exists processing_started_at timestamptz;
create index if not exists post_variants_processing_idx on public.post_variants (processing_started_at)
  where status = 'processing';

alter table public.media add column if not exists kind text not null default 'image';
alter table public.media drop constraint if exists media_kind_check;
alter table public.media add constraint media_kind_check check (kind in ('image', 'video'));
alter table public.media add column if not exists duration_seconds numeric;

-- Onboarding: remember that the person has been through the "invite your team" step.
alter table public.organizations add column if not exists onboarded_at timestamptz;
update public.organizations set onboarded_at = coalesce(onboarded_at, created_at);
