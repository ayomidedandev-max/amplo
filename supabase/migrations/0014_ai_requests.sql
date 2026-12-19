-- One row per AI caption written, so each workspace can have a daily limit.
create table if not exists public.ai_requests (
  id bigserial primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists ai_requests_org_time on public.ai_requests (organization_id, created_at desc);
alter table public.ai_requests enable row level security;
-- No policies: only the server (secret key) reads or writes this table.
