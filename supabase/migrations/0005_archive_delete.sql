-- Archive (hide, keep forever) and soft delete (kept 7 days, then purged).
alter table public.posts add column if not exists archived_at timestamptz;
alter table public.posts add column if not exists deleted_at timestamptz;
alter table public.posts add column if not exists deleted_reason text check (deleted_reason in ('user', 'platform'));

-- Tracks whether each published post still exists on the platform.
alter table public.post_variants add column if not exists removed_on_platform_at timestamptz;
alter table public.post_variants add column if not exists checked_at timestamptz;

create index if not exists posts_deleted_idx on public.posts (deleted_at) where deleted_at is not null;
create index if not exists variants_check_idx on public.post_variants (checked_at nulls first)
  where status = 'published' and removed_on_platform_at is null;
