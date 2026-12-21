-- FitQuest profile: a profile photo, and letting residents delete their own account.
-- Already applied to the project; kept here so the schema is in the repo.

alter table public.profiles add column if not exists avatar_url text;

-- Deletes the signed-in resident's account and, through the foreign keys,
-- their posts, cheers, group walks and reports. Their activities and claims
-- reference profiles, so they are removed first. Photos are removed by the app
-- through the Storage API before it calls this.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from public.claims where user_id = uid;
  delete from public.activities where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
