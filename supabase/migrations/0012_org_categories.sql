-- Amplo is for any organization now, not just student associations.
-- "What does your organization specialize in?" uses these categories, plus "Other" with your own words.

alter table public.organizations drop constraint if exists organizations_kind_check;

update public.organizations set kind = 'student_group' where kind = 'student_association';
update public.organizations set kind = 'business' where kind = 'small_business';

alter table public.organizations
  add constraint organizations_kind_check check (
    kind in (
      'education', 'student_group', 'business', 'finance', 'technology', 'health', 'media',
      'hospitality', 'non_profit', 'faith_group', 'government', 'other'
    )
  );
alter table public.organizations alter column kind set default 'other';

-- What they typed when they picked "Other".
alter table public.organizations add column if not exists kind_other text
  check (char_length(kind_other) <= 60);
