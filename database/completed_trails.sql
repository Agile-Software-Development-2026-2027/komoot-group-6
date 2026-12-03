-- Used by Profile endpoints (POST and GET /api/profile/completed-trails).
-- Creates table if not exists; drops and recreates all policies.

begin;

create table if not exists public.completed_trails (
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  trail_id     uuid        not null references public.trails (id) on delete cascade,
  completed_at timestamptz not null default now(),
-- Constraint: A trail can only be marked as completed once per user. Duplicate inserts throw SQLSTATE 23505 (mapped to HTTP 409).
  primary key (user_id, trail_id)
);

-- Retrocompatible timing columns for completed hikes (older rows keep NULL / default false).
alter table public.completed_trails
  add column if not exists duration_min integer check (duration_min > 0),
  add column if not exists duration_sec integer check (duration_sec > 0),
  add column if not exists avg_speed_kmh double precision check (avg_speed_kmh > 0),
  add column if not exists duration_is_estimated boolean not null default false,
  add column if not exists route_times_geojson jsonb;



-- RLS: Users can only select, insert, and delete their own records.
-- 'to authenticated': Restricts policy scope strictly to logged-in users (no anonymous access).
-- "(select auth.uid())": l'id dell'utente si calcola una volta per query e non per ogni riga.
alter table public.completed_trails enable row level security;

drop policy if exists "Users read their completed trails" on public.completed_trails;
create policy "Users read their completed trails"
  on public.completed_trails for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users mark trails completed for themselves" on public.completed_trails;
create policy "Users mark trails completed for themselves"
  on public.completed_trails for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.trails t where t.id = completed_trails.trail_id)
  );

drop policy if exists "Users update their completed trails" on public.completed_trails;
create policy "Users update their completed trails"
  on public.completed_trails for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Protect user_id, trail_id, and points_earned from being modified on UPDATE.
revoke update on public.completed_trails from anon, authenticated;
grant update (
  completed_at,
  duration_min,
  duration_sec,
  avg_speed_kmh,
  duration_is_estimated,
  route_times_geojson
) on public.completed_trails to authenticated;

drop policy if exists "Users remove their completed trails" on public.completed_trails;
create policy "Users remove their completed trails"
  on public.completed_trails for delete
  to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 
'reload schema';
commit;