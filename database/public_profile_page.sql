-- Public profile page (GET /api/profile/users/:username).
-- Requires profiles.is_public (profiles_visibility.sql) and completed_trails.
-- Safe to run again.
--
-- RLS only lets each user read their own completed_trails, so the trails completed
-- by a public profile are returned by this function (security definer).
-- Only public trails are included. A private profile always gets an empty list.
begin;

-- duration_sec and duration_is_estimated are used by the hike replay
-- (GET /api/profile/users/:username/completed-trails/:trailId/replay).
-- The return type changed, so the old function has to be dropped first.
drop function if exists public.get_public_profile_completed(uuid);

create function public.get_public_profile_completed(p_profile_id uuid)
returns table (trail_id uuid, completed_at timestamptz, duration_sec integer, duration_is_estimated boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.trail_id, c.completed_at, c.duration_sec, c.duration_is_estimated
  from public.completed_trails as c
  inner join public.profiles as p on p.id = c.user_id
  inner join public.trails as t on t.id = c.trail_id
  where p.id = p_profile_id
    and p.is_public
    and t.is_public
  order by c.completed_at desc;
$$;

revoke all on function public.get_public_profile_completed(uuid) from public, anon, authenticated;
grant execute on function public.get_public_profile_completed(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
