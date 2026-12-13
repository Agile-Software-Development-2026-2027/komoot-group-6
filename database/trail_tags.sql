begin;

create table if not exists public.trail_tags (
  trail_id uuid primary key references public.trails (id) on delete cascade,
  tags text[] not null check (cardinality(tags) <= 10 and array_position(tags, null) is null)
);

alter table public.trail_tags enable row level security;

revoke all on public.trail_tags from public, anon, authenticated;
grant select, insert, update on public.trail_tags to authenticated;

drop policy if exists trail_tags_owner on public.trail_tags;
create policy trail_tags_owner
  on public.trail_tags for all
  to authenticated
  using (exists (
    select 1 from public.trails t
    where t.id = trail_tags.trail_id
      and t.created_by = (select auth.uid())
      and t.source = 'gpx'
  ));

notify pgrst, 'reload schema';

commit;
