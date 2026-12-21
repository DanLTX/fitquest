-- FitQuest: DELETE ALL USER DATA. PERMANENT, CANNOT BE UNDONE.
-- Removes every account and everything they did. Keeps the rewards catalogue.
-- Run in Supabase > SQL Editor (it runs with admin rights there).
-- Optional first: Database > Backups, or export the tables as CSV.

begin;

-- Children first, so foreign keys never block a delete.
delete from public.claims;        -- claimed vouchers
delete from public.activities;    -- walks, reps, mission claims

do $$
begin
  if to_regclass('public.reports') is not null then
    delete from public.reports;   -- hazard + wildlife reports (only if the table exists)
  end if;
end $$;

delete from public.profiles;      -- names, township/precinct, points, league
delete from auth.users;           -- the sign-in accounts themselves (emails, passwords)

commit;

-- Check: every count should be 0.
select
  (select count(*) from auth.users)       as users,
  (select count(*) from public.profiles)  as profiles,
  (select count(*) from public.activities) as activities,
  (select count(*) from public.claims)    as claims;
