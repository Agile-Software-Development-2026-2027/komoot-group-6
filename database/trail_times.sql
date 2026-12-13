-- Times of a single trail: who completed it and how long it took (GET /api/trails/:id/times).
-- Run after completed_trails.sql, completed_trails_duration.sql and profiles_visibility.sql.
begin;

-- The time of a completion is duration_sec (GPX or estimate) or, when the hiker typed it, duration_min.
-- Estimated times (completed without GPX and without a typed duration) are listed after the others, without a rank.
-- Ties share the same rank. Only public profiles are listed, as in the other leaderboards.
-- The list has at most p_limit entries, plus the caller's own entry when it is further down.
-- Returns no row when the trail does not exist or cannot be seen, so the backend can answer 404.
create or replace function public.get_trail_times(
  p_trail_id uuid,
  p_limit integer
)
returns table (times jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select jsonb_agg(to_jsonb(listed) - 'place' order by listed.place)
    from (
      select
        case when timed.is_estimated then null
          else (rank() over (partition by timed.is_estimated order by timed.duration_sec))::integer
        end as rank,
        row_number() over (
          order by timed.is_estimated, timed.duration_sec, timed.completed_at, timed.username
        ) as place,
        timed.username,
        timed.display_name,
        timed.level,
        timed.duration_sec,
        timed.is_estimated,
        timed.from_gpx,
        timed.completed_at,
        timed.is_mine
      from (
        select
          p.username,
          p.display_name,
          p.level,
          coalesce(c.duration_sec, c.duration_min * 60) as duration_sec,
          c.duration_is_estimated as is_estimated,
          (c.duration_sec is not null and not c.duration_is_estimated) as from_gpx,
          c.completed_at,
          coalesce(p.id = (select auth.uid()), false) as is_mine
        from public.completed_trails as c
        inner join public.profiles as p on p.id = c.user_id
        where c.trail_id = t.id
          and p.is_public
          and coalesce(c.duration_sec, c.duration_min * 60) is not null
      ) as timed
    ) as listed
    -- 10 and 100: same default and maximum as TRAIL_TIMES_LIMIT in backend/src/config/leaderboard.config.js
    where listed.place <= least(greatest(coalesce(p_limit, 10), 1), 100)
      or listed.is_mine
  ), '[]'::jsonb)
  from public.trails as t
  where t.id = p_trail_id and (t.is_public or t.created_by = (select auth.uid()));
$$;

-- Only logged-in users can call it
revoke all on function public.get_trail_times(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_trail_times(uuid, integer) to authenticated;

notify pgrst, 'reload schema';

commit;