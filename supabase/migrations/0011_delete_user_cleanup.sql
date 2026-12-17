-- Deleting a person (Supabase → Authentication → Users → Delete) used to fail if they had created a workspace.
-- Now, when a person is deleted:
--   • workspaces where they were the only member are deleted with them (posts, accounts and invites go too);
--   • shared workspaces are kept: if no other admin is left, the longest-standing member becomes admin,
--     and "created by" moves to an admin who is still there.

alter table public.organizations alter column created_by drop not null;
alter table public.organizations drop constraint if exists organizations_created_by_fkey;
alter table public.organizations
  add constraint organizations_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

create or replace function public.before_user_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  org record;
  heir uuid;
begin
  for org in
    select distinct o.id
    from public.organizations o
    left join public.memberships m on m.organization_id = o.id and m.user_id = old.id
    where o.created_by = old.id or m.user_id is not null
  loop
    if not exists (
      select 1 from public.memberships where organization_id = org.id and user_id <> old.id
    ) then
      -- Nobody else is in this workspace: remove it.
      delete from public.organizations where id = org.id;
    else
      -- Someone else stays: make sure an admin remains.
      if not exists (
        select 1 from public.memberships
        where organization_id = org.id and user_id <> old.id and role = 'admin'
      ) then
        update public.memberships set role = 'admin'
        where organization_id = org.id
          and user_id = (
            select user_id from public.memberships
            where organization_id = org.id and user_id <> old.id
            order by created_at limit 1
          );
      end if;
      select user_id into heir from public.memberships
      where organization_id = org.id and user_id <> old.id and role = 'admin'
      order by created_at limit 1;
      update public.organizations set created_by = heir
      where id = org.id and created_by = old.id;
    end if;
  end loop;
  return old;
end;
$$;

revoke all on function public.before_user_deleted() from public, anon, authenticated;

drop trigger if exists before_user_deleted on auth.users;
create trigger before_user_deleted
  before delete on auth.users
  for each row execute function public.before_user_deleted();
