-- Library: let people remove a photo or video from the Library even while a post still uses it.
-- The file stays (the post needs it); it just stops showing in the Library.
alter table public.media add column if not exists hidden_from_library boolean not null default false;
