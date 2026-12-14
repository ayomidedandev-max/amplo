-- Posts can now hold several photos (Instagram carousels). Keep them in order.
alter table public.media add column if not exists position int not null default 0;
create index if not exists media_post_position_idx on public.media (post_id, position);
