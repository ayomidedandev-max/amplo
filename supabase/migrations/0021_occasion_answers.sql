-- Holiday reminders on Home: what each person answered, so a reminder never comes back.
-- Only the app's server can read or change this table.
create table if not exists public.occasion_answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  occasion text not null check (char_length(occasion) <= 40),
  occasion_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, organization_id, occasion, occasion_date)
);
alter table public.occasion_answers enable row level security;
revoke all on public.occasion_answers from anon, authenticated;
grant all on public.occasion_answers to service_role;
