-- Saved hashtag sets -----------------------------------------------------------
create table public.hashtag_sets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  tags text[] not null check (cardinality(tags) between 1 and 30),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index hashtag_sets_org_idx on public.hashtag_sets (organization_id);
alter table public.hashtag_sets enable row level security;
create policy "members read hashtag sets" on public.hashtag_sets
  for select to authenticated using (public.is_member(organization_id));
create policy "members add hashtag sets" on public.hashtag_sets
  for insert to authenticated with check (public.is_member(organization_id) and created_by = auth.uid());
create policy "members delete hashtag sets" on public.hashtag_sets
  for delete to authenticated using (public.is_member(organization_id));

-- Events and campaigns ----------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  starts_at timestamptz not null,
  venue text check (char_length(venue) <= 160),
  description text check (char_length(description) <= 500),
  flyer_path text,
  flyer_url text,
  flyer_width int,
  flyer_height int,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index events_org_start_idx on public.events (organization_id, starts_at);
alter table public.events enable row level security;
create policy "members read events" on public.events
  for select to authenticated using (public.is_member(organization_id));
create policy "members add events" on public.events
  for insert to authenticated with check (public.is_member(organization_id) and created_by = auth.uid());
create policy "members delete events" on public.events
  for delete to authenticated using (public.is_member(organization_id));
create policy "members update events" on public.events
  for update to authenticated using (public.is_member(organization_id)) with check (public.is_member(organization_id));

alter table public.posts add column if not exists event_id uuid references public.events (id) on delete set null;
alter table public.posts add column if not exists campaign_step text;
create index if not exists posts_event_idx on public.posts (event_id);

-- Notifications ----------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "people read their notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "people mark their notifications read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Browser / phone push subscriptions (server-only).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
