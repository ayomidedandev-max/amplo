-- People's own sessions can only READ (and only their own workspaces, through the policies above).
-- Every change goes through the app's server, which picks each field itself. So nobody can skip the app,
-- talk to the database directly, and set fields the app never offers them (role, status, file paths, plan...).
drop policy if exists "admins update their organization" on public.organizations;
drop policy if exists "members create posts" on public.posts;
drop policy if exists "members update posts" on public.posts;
drop policy if exists "members delete draft posts" on public.posts;
drop policy if exists "members add hashtag sets" on public.hashtag_sets;
drop policy if exists "members delete hashtag sets" on public.hashtag_sets;
drop policy if exists "members add events" on public.events;
drop policy if exists "members update events" on public.events;
drop policy if exists "members delete events" on public.events;
drop policy if exists "people mark their notifications read" on public.notifications;

revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
-- Tables added later start the same way.
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon, authenticated;
