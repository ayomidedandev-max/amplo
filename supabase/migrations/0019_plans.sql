-- Which plan each person is on. A workspace uses the plan of its owner (organizations.created_by).
-- No row means Free. Only the app's server can read or change this table.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'team')),
  paid_until timestamptz, -- null = no end date
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant all on public.subscriptions to service_role;

-- Captions and Campaign Studio+ plans have separate monthly allowances.
alter table public.ai_requests add column if not exists kind text not null default 'caption'
  check (kind in ('caption', 'studio'));

-- Bytes stored across every workspace a person owns. A file used by several posts counts once.
create or replace function public.owner_storage_bytes(p_owner uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(b), 0)::bigint from (
    select max(m.bytes)::bigint as b
    from public.media m
    join public.organizations o on o.id = m.organization_id
    where o.created_by = p_owner
    group by m.storage_path
  ) files;
$$;
revoke all on function public.owner_storage_bytes(uuid) from public, anon, authenticated;
grant execute on function public.owner_storage_bytes(uuid) to service_role;
