-- Team invites: an admin creates a one-time link for a specific email address.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  role text not null default 'editor' check (role in ('admin', 'editor')),
  token text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null
);
create index invitations_org_idx on public.invitations (organization_id) where accepted_at is null;

alter table public.invitations enable row level security;
-- Admins can see their workspace's invites; everything else happens on the server.
create policy "admins read invitations" on public.invitations
  for select to authenticated using (public.is_member(organization_id, 'admin'));
revoke insert, update, delete on public.invitations from anon, authenticated;
