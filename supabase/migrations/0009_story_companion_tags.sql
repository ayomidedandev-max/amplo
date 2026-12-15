-- 0009: Instagram collaborators and people tags, and "also share to Story".
alter table public.posts add column if not exists collaborators text[] not null default '{}';
alter table public.posts add column if not exists user_tags text[] not null default '{}';
-- A Story that goes out with a feed post / Reel is its own post, linked to the main one.
alter table public.posts add column if not exists parent_post_id uuid references public.posts (id) on delete cascade;
create index if not exists posts_parent_idx on public.posts (parent_post_id) where parent_post_id is not null;
