-- Scheduling: a once-a-minute timer inside the database calls the app,
-- which picks up posts whose time has come and publishes them.

-- Supabase ships these extensions; they only need switching on.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Atomically claims up to max_posts due posts (scheduled → publishing), so two
-- timer runs can never publish the same post twice. Also gives up on posts that
-- have been stuck "publishing" for over 15 minutes.
create or replace function public.claim_due_posts(max_posts int default 3)
returns setof public.posts
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.posts
     set status = 'failed', updated_at = now()
   where status = 'publishing'
     and updated_at < now() - interval '15 minutes';

  return query
  update public.posts p
     set status = 'publishing', updated_at = now()
   where p.id in (
     select id from public.posts
      where status = 'scheduled' and scheduled_at <= now()
      order by scheduled_at
      limit max_posts
      for update skip locked
   )
  returning p.*;
end;
$$;

-- Only the server (service role) may call it.
revoke execute on function public.claim_due_posts(int) from public, anon, authenticated;
