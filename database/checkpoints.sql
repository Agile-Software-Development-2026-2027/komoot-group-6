-- =====================================================================
-- Checkpoints (waypoints) of a trail: summit, hut, water, lake,
-- viewpoint, bar, parking, campsite, waypoint (plus start/end).
-- Run after schema.sql (see README.md). Safe to run again.
-- =====================================================================
begin;

create table if not exists public.checkpoints (
  id          uuid    not null default gen_random_uuid() primary key,
  trail_id    uuid    not null references public.trails (id) on delete cascade,
  name        text    not null,
  description text,
  kind        text    not null default 'waypoint'
                      check (kind in (
                        'start', 'end', 'summit', 'hut', 'water',
                        'lake', 'viewpoint', 'bar', 'parking', 'campsite', 'waypoint'
                      )),
  "position"  integer not null default 0,   -- order of the checkpoint along the trail
  location    extensions.geography(Point, 4326) not null,
  elevation_m integer
);

-- Keep the allowed waypoint kinds up to date on existing databases.
alter table public.checkpoints
  drop constraint if exists checkpoints_kind_check,
  add constraint checkpoints_kind_check check (kind in (
    'start', 'end', 'summit', 'hut', 'water',
    'lake', 'viewpoint', 'bar', 'parking', 'campsite', 'waypoint'
  ));

create index if not exists checkpoints_trail_idx on public.checkpoints (trail_id);
create index if not exists checkpoints_trail_position_idx on public.checkpoints (trail_id, "position", id);

alter table public.checkpoints enable row level security;

-- Checkpoints follow the visibility of their trail.
drop policy if exists checkpoints_select on public.checkpoints;
create policy checkpoints_select
  on public.checkpoints for select
  using (exists (select 1 from public.trails t where t.id = checkpoints.trail_id));

-- Only the author of the trail can add, change or delete its checkpoints.
drop policy if exists checkpoints_write on public.checkpoints;
create policy checkpoints_write
  on public.checkpoints for all
  to authenticated
  using (exists (
    select 1 from public.trails t
    where t.id = checkpoints.trail_id and t.created_by = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.trails t
    where t.id = checkpoints.trail_id and t.created_by = (select auth.uid())
  ));

-- Read the checkpoints of one trail with [lng, lat] coordinates, ordered along the route.
-- Runs as security invoker so RLS on checkpoints (and trails) controls visibility.
create or replace function public.get_trail_checkpoints(p_trail_id uuid)
returns table (
  id          uuid,
  name        text,
  description text,
  kind        text,
  "position"  integer,
  elevation_m integer,
  lng         double precision,
  lat         double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    c.id,
    c.name,
    c.description,
    coalesce(c.kind, 'waypoint') as kind,
    c."position",
    c.elevation_m,
    st_x(c.location::geometry) as lng,
    st_y(c.location::geometry) as lat
  from public.checkpoints c
  where c.trail_id = p_trail_id
  order by c."position" asc, c.id asc;
$$;

revoke execute on function public.get_trail_checkpoints(uuid) from public;
grant execute on function public.get_trail_checkpoints(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
