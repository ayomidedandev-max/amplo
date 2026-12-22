-- People who asked for early access on the website. Only the app's server can write here.
create table if not exists public.early_access (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) <= 254),
  organization text check (char_length(organization) <= 120),
  platforms text[] not null default '{}'
    check (platforms <@ array['instagram', 'facebook', 'linkedin', 'tiktok', 'x', 'youtube', 'threads']::text[]),
  created_at timestamptz not null default now()
);
alter table public.early_access enable row level security;
revoke all on public.early_access from anon, authenticated;
grant all on public.early_access to service_role;
create index if not exists early_access_created_idx on public.early_access (created_at desc);
