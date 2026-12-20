-- Hype Plan: AI-planned content ideas for an event.
alter table public.events add column if not exists audience text check (char_length(audience) <= 200);
alter table public.events add column if not exists goal text check (char_length(goal) <= 60);
alter table public.events add column if not exists vibe text check (char_length(vibe) <= 120);
alter table public.events add column if not exists assets text check (char_length(assets) <= 500);
alter table public.events add column if not exists plan_trends text;
alter table public.events add column if not exists plan_generated_at timestamptz;

create table if not exists public.hype_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  position int not null default 0,
  planned_for timestamptz not null,
  platform text not null default 'any',
  format text not null default 'graphic',
  title text not null,
  idea text not null,
  visual text,
  caption text,
  purpose text,
  status text not null default 'idea' check (status in ('idea', 'added')),
  post_id uuid references public.posts (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists hype_items_event_idx on public.hype_items (event_id, planned_for);
alter table public.hype_items enable row level security;
drop policy if exists "members read hype items" on public.hype_items;
create policy "members read hype items" on public.hype_items
  for select to authenticated using (public.is_member(organization_id));
-- Writes go through the server only.
