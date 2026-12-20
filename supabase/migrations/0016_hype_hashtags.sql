-- Campaign Studio+ ideas carry suggested hashtags.
alter table public.hype_items add column if not exists hashtags text[] not null default '{}';
