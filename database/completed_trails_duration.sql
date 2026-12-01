-- The duration entered by the hiker, in whole minutes. Older rows keep NULL.
begin;

alter table public.completed_trails
  add column if not exists duration_min integer check (duration_min > 0);

notify pgrst, 'reload schema';

commit;
