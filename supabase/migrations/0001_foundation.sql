-- Stack foundation: workspaces, members, connected social accounts, posts.
-- Every table belongs to an organization (workspace). Row Level Security (RLS)
-- makes sure people only ever see their own organization's rows.


-- Workspaces ---------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  parent_organization text check (char_length(parent_organization) <= 160),
  kind text not null default 'student_association'
    check (kind in ('student_association', 'faith_group', 'non_profit', 'small_business', 'other')),
  description text check (char_length(description) <= 280),
  timezone text not null default 'Africa/Lagos',
  logo_url text,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.memberships (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('admin', 'editor')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- Helper used by every policy: is the signed-in person in this workspace?
create or replace function public.is_member(org uuid, required_role text default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org
      and m.user_id = auth.uid()
      and (required_role is null or m.role = required_role)
  );
$$;

-- Creates a workspace and makes the creator its admin, in one step.
create or replace function public.create_organization(
  p_name text,
  p_parent_organization text,
  p_kind text,
  p_description text,
  p_timezone text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into public.organizations (name, parent_organization, kind, description, timezone, created_by)
  values (trim(p_name), nullif(trim(p_parent_organization), ''), p_kind, nullif(trim(p_description), ''),
          coalesce(nullif(p_timezone, ''), 'Africa/Lagos'), auth.uid())
  returning id into new_id;
  insert into public.memberships (organization_id, user_id, role) values (new_id, auth.uid(), 'admin');
  return new_id;
end;
$$;

-- Connected social accounts ------------------------------------------------
-- Access tokens are encrypted by the app before they are stored, and this
-- table is never readable from the browser: only the server touches it.
create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook', 'linkedin')),
  external_id text not null,
  username text,
  access_token_encrypted text not null,
  token_expires_at timestamptz,
  status text not null default 'connected' check (status in ('connected', 'expiring', 'disconnected')),
  connected_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, platform, external_id)
);

-- A token-free view members may read.
create view public.social_account_summaries
with (security_invoker = true) as
  select id, organization_id, platform, external_id, username, token_expires_at, status, created_at
  from public.social_accounts;

-- Posts --------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  caption text not null default '' check (char_length(caption) <= 2200),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'publishing', 'published', 'partially_published', 'failed')),
  scheduled_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_org_created_idx on public.posts (organization_id, created_at desc);
create index posts_due_idx on public.posts (scheduled_at) where status = 'scheduled';

-- One row per platform the post goes to.
create table public.post_variants (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  caption text check (char_length(caption) <= 2200),
  status text not null default 'pending'
    check (status in ('pending', 'publishing', 'published', 'failed')),
  external_media_id text,
  external_container_id text,
  permalink text,
  error text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id, social_account_id)
);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  post_id uuid references public.posts (id) on delete set null,
  storage_path text not null,
  public_url text not null,
  mime_type text not null,
  width int,
  height int,
  bytes int,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index media_post_idx on public.media (post_id);

-- Every call to a platform, kept for debugging and support.
create table public.publish_attempts (
  id uuid primary key default gen_random_uuid(),
  post_variant_id uuid not null references public.post_variants (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  ok boolean not null,
  error jsonb
);
create index publish_attempts_variant_idx on public.publish_attempts (post_variant_id);

-- Row Level Security --------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.social_accounts enable row level security;
alter table public.posts enable row level security;
alter table public.post_variants enable row level security;
alter table public.media enable row level security;
alter table public.publish_attempts enable row level security;

create policy "members read their organization" on public.organizations
  for select to authenticated using (public.is_member(id));
create policy "admins update their organization" on public.organizations
  for update to authenticated using (public.is_member(id, 'admin')) with check (public.is_member(id, 'admin'));

create policy "members see their workspace's members" on public.memberships
  for select to authenticated using (public.is_member(organization_id));

-- social_accounts: deliberately NO policies for browser roles (tokens stay server-side).
-- Members read the token-free view, which runs with their own rights, so give it a policy-backed path:
create policy "members read account summaries" on public.social_accounts
  for select to authenticated using (public.is_member(organization_id));
revoke select on public.social_accounts from anon, authenticated;
grant select on public.social_account_summaries to authenticated;
grant select (id, organization_id, platform, external_id, username, token_expires_at, status, created_at)
  on public.social_accounts to authenticated;

create policy "members read posts" on public.posts
  for select to authenticated using (public.is_member(organization_id));
create policy "members create posts" on public.posts
  for insert to authenticated with check (public.is_member(organization_id) and created_by = auth.uid());
create policy "members update posts" on public.posts
  for update to authenticated using (public.is_member(organization_id)) with check (public.is_member(organization_id));
create policy "members delete draft posts" on public.posts
  for delete to authenticated using (public.is_member(organization_id) and status = 'draft');

create policy "members read variants" on public.post_variants
  for select to authenticated using (
    exists (select 1 from public.posts p where p.id = post_id and public.is_member(p.organization_id))
  );

create policy "members read media" on public.media
  for select to authenticated using (public.is_member(organization_id));

create policy "members read attempts" on public.publish_attempts
  for select to authenticated using (
    exists (
      select 1 from public.post_variants v join public.posts p on p.id = v.post_id
      where v.id = post_variant_id and public.is_member(p.organization_id)
    )
  );

grant execute on function public.create_organization(text, text, text, text, text) to authenticated;
grant execute on function public.is_member(uuid, text) to authenticated;

-- Media storage --------------------------------------------------------------
-- Public bucket: Instagram must be able to download images from a public URL.
-- Uploads happen only on the server with the secret key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 8388608, array['image/jpeg'])
on conflict (id) do nothing;
