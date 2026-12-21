-- Accounts can be removed from a workspace (hidden from its lists; post history kept).
alter table public.social_accounts drop constraint if exists social_accounts_status_check;
alter table public.social_accounts
  add constraint social_accounts_status_check check (status in ('connected', 'expiring', 'disconnected', 'removed'));
