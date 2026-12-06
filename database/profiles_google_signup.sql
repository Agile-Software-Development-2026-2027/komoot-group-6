-- =====================================================================
-- Google sign-up: profile created on the first Google access
-- Run in the Supabase SQL Editor AFTER profiles_birth_date_level.sql.
-- Safe to run again.
--
-- 1. handle_new_user (creates the profile of every new user) now also
--    works for users who sign up with Google:
--    - display name and picture are taken from the Google account
--    - the automatic username follows the sign-up rules: only letters,
--      numbers and _, at most 30 characters, never already used
--    - birth_date stays empty: the user completes the profile on the site
-- 2. profile_is_complete(): tells the logged-in user whether their
--    profile is complete, without showing the birth date (it stays private)
-- 3. complete_profile(username, birth date): the only way to set the
--    birth date, once, on your own profile
-- =====================================================================

begin;

-- 1. Sign-up trigger ---------------------------------------------------
-- Users of the sign-up form send username, display_name and birth_date
-- in the metadata (nothing changes for them). Google sends instead
-- full_name / name and avatar_url / picture, and no username.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  meta      jsonb   := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  chosen    text    := meta->>'username';                -- null with Google
  base      text;
  id_chars  text    := replace(new.id::text, '-', '');   -- 32 characters, unique per user
  n         integer := 4;                                -- id characters added to the name
begin
  if chosen is null then
    -- "mario.rossi@gmail.com" → "mariorossi": only the allowed characters
    base := regexp_replace(split_part(new.email, '@', 1), '[^A-Za-z0-9_]', '', 'g');
    if length(base) < 3 then
      base := 'user';
    end if;

    -- base + "_" + n characters of the id, 30 characters at most ("mariorossi_3f2a").
    -- If someone already has it, more characters of the id are used.
    loop
      chosen := left(base, 30 - 1 - n) || '_' || left(id_chars, n);
      exit when n >= 12
        or not exists (select 1 from profiles where lower(username) = lower(chosen));
      n := n + 4;
    end loop;
  end if;

  insert into public.profiles (id, username, display_name, avatar_url, birth_date)
  values (
    new.id,
    chosen,
    left(coalesce(meta->>'display_name', meta->>'full_name', meta->>'name',
                  split_part(new.email, '@', 1)), 64),
    coalesce(meta->>'avatar_url', meta->>'picture'),
    nullif(meta->>'birth_date', '')::date
  );
  return new;
end $function$;

-- 2. Is my profile complete? -------------------------------------------
-- Complete = it has a birth date. Users cannot read birth_date (see the
-- grants in profiles_birth_date_level.sql): this function only answers
-- true/false, and only about the logged-in user (auth.uid()).
create or replace function public.profile_is_complete()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(
    (select birth_date is not null from profiles where id = auth.uid()),
    false
  );
$function$;

-- 3. Complete the profile ----------------------------------------------
-- Sets username and birth date of the logged-in user, only while the
-- birth date is still empty: once completed, the age cannot be changed.
-- Returns true if the profile was completed now, false if it already was.
-- A username already used makes the update fail with a unique violation

create or replace function public.complete_profile(new_username text, new_birth_date date)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '28000';
  end if;

  -- The same rules as the sign-up form are checked here too: the function
  -- can also be called directly through the Supabase API, skipping our backend.
  -- Keep them equal to USERNAME_LENGTH, MIN_AGE and MAX_AGE in auth.config.js.
  if new_username is null or new_username !~ '^[A-Za-z0-9_]{3,30}$' then
    raise exception 'Invalid username' using errcode = '22023';
  end if;
  if new_birth_date is null
     or new_birth_date > current_date - interval '14 years'
     or new_birth_date < current_date - interval '120 years' then
    raise exception 'Invalid birth date' using errcode = '22023';
  end if;

  update profiles
     set username = new_username,
         birth_date = new_birth_date
   where id = auth.uid()
     and birth_date is null;

  return found;   -- true if one row was updated
end $function$;

-- Only logged-in users: Supabase gives EXECUTE to everyone by default.
revoke execute on function public.profile_is_complete() from public, anon;
grant execute on function public.profile_is_complete() to authenticated;

revoke execute on function public.complete_profile(text, date) from public, anon;
grant execute on function public.complete_profile(text, date) to authenticated;

commit;