-- FitQuest Ranked 1v1: live push-up / squat battles with ELO.
-- Players never write ratings or results directly: matchmaking, rep submission
-- and ELO all run in these security-definer functions.
-- Already applied to the project; kept here so the schema is in the repo.

create table if not exists public.ratings (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  exercise text not null check (exercise in ('squat', 'pushup')),
  elo      int  not null default 1000,
  wins     int  not null default 0,
  losses   int  not null default 0,
  draws    int  not null default 0,
  primary key (user_id, exercise)
);
create index if not exists ratings_ladder_idx on public.ratings (exercise, elo desc);

create table if not exists public.battles (
  id          bigint generated always as identity primary key,
  exercise    text not null check (exercise in ('squat', 'pushup')),
  status      text not null default 'waiting' check (status in ('waiting', 'live', 'done', 'cancelled')),
  duration    int  not null default 60,
  p1_id       uuid not null references auth.users (id) on delete cascade,
  p1_name     text not null,
  p1_elo      int  not null,
  p2_id       uuid references auth.users (id) on delete cascade,
  p2_name     text,
  p2_elo      int,
  starts_at   timestamptz,
  p1_reps     int,
  p2_reps     int,
  p1_delta    int,
  p2_delta    int,
  winner_id   uuid,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists battles_queue_idx on public.battles (exercise, status, created_at);
create index if not exists battles_p1_idx on public.battles (p1_id);
create index if not exists battles_p2_idx on public.battles (p2_id);

alter table public.ratings enable row level security;
alter table public.battles enable row level security;
create policy "ratings readable" on public.ratings for select to authenticated using (true);
create policy "battles readable" on public.battles for select to authenticated using (true);
-- No insert/update/delete policies: only the functions below change these tables.

-- Live updates for the battle screen.
alter publication supabase_realtime add table public.battles;

-- Settle a finished battle: ELO (K = 32), win/loss/draw counts, points.
create or replace function public.settle_battle(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.battles;
  r1 int; r2 int; s1 numeric; e1 numeric; d1 int;
begin
  select * into b from public.battles where id = p_id for update;
  if not found or b.status <> 'live' then return; end if;
  r1 := coalesce(b.p1_reps, 0); r2 := coalesce(b.p2_reps, 0);
  s1 := case when r1 > r2 then 1 when r1 < r2 then 0 else 0.5 end;
  e1 := 1 / (1 + power(10, (b.p2_elo - b.p1_elo) / 400.0));
  d1 := round(32 * (s1 - e1));

  update public.ratings set elo = greatest(100, elo + d1),
    wins = wins + (s1 = 1)::int, losses = losses + (s1 = 0)::int, draws = draws + (s1 = 0.5)::int
    where user_id = b.p1_id and exercise = b.exercise;
  update public.ratings set elo = greatest(100, elo - d1),
    wins = wins + (s1 = 0)::int, losses = losses + (s1 = 1)::int, draws = draws + (s1 = 0.5)::int
    where user_id = b.p2_id and exercise = b.exercise;

  update public.profiles set points = coalesce(points, 0) + case when s1 = 1 then 30 when s1 = 0.5 then 10 else 5 end where id = b.p1_id;
  update public.profiles set points = coalesce(points, 0) + case when s1 = 0 then 30 when s1 = 0.5 then 10 else 5 end where id = b.p2_id;

  update public.battles set status = 'done', p1_reps = r1, p2_reps = r2, p1_delta = d1, p2_delta = -d1,
    winner_id = case when s1 = 1 then b.p1_id when s1 = 0 then b.p2_id end, finished_at = now()
    where id = p_id;
end $$;
revoke all on function public.settle_battle(bigint) from public, anon, authenticated;

-- Join the queue: match the closest-rated waiting player, or start waiting.
create or replace function public.find_battle(p_exercise text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me_name text; me_elo int;
  b public.battles;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if p_exercise not in ('squat', 'pushup') then raise exception 'Unknown exercise'; end if;
  select name into me_name from public.profiles where id = uid;
  if me_name is null then raise exception 'Create your profile first'; end if;

  insert into public.ratings (user_id, exercise) values (uid, p_exercise) on conflict do nothing;
  select elo into me_elo from public.ratings where user_id = uid and exercise = p_exercise;

  update public.battles set status = 'cancelled' where p1_id = uid and status = 'waiting';

  select * into b from public.battles
    where status = 'waiting' and exercise = p_exercise and p1_id <> uid and created_at > now() - interval '3 minutes'
    order by abs(p1_elo - me_elo), created_at
    limit 1 for update skip locked;

  if found then
    update public.battles set p2_id = uid, p2_name = me_name, p2_elo = me_elo, status = 'live',
      starts_at = now() + interval '10 seconds'
      where id = b.id returning * into b;
  else
    insert into public.battles (exercise, p1_id, p1_name, p1_elo)
      values (p_exercise, uid, me_name, me_elo) returning * into b;
  end if;
  return json_build_object('battle', row_to_json(b), 'now', now());
end $$;

create or replace function public.cancel_battle(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.battles set status = 'cancelled' where id = p_id and p1_id = auth.uid() and status = 'waiting';
end $$;

-- Send your final count once the clock runs out. Capped at 150 reps a minute.
create or replace function public.submit_battle(p_id bigint, p_reps int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b public.battles;
  reps int := least(greatest(coalesce(p_reps, 0), 0), 150);
begin
  select * into b from public.battles where id = p_id for update;
  if not found then raise exception 'No such battle'; end if;
  if uid not in (b.p1_id, b.p2_id) then raise exception 'Not your battle'; end if;
  if b.status = 'live' then
    if now() < b.starts_at + make_interval(secs => b.duration) - interval '3 seconds' then
      raise exception 'The battle is still running';
    end if;
    if uid = b.p1_id and b.p1_reps is null then update public.battles set p1_reps = reps where id = p_id;
    elsif uid = b.p2_id and b.p2_reps is null then update public.battles set p2_reps = reps where id = p_id;
    end if;
    select * into b from public.battles where id = p_id;
    if b.p1_reps is not null and b.p2_reps is not null then perform public.settle_battle(p_id); end if;
  end if;
  select * into b from public.battles where id = p_id;
  return row_to_json(b);
end $$;

-- If the other player drops out, settle 20 s after the end; a missing count is 0.
create or replace function public.finish_battle(p_id bigint)
returns json language plpgsql security definer set search_path = '' as $$
declare b public.battles;
begin
  select * into b from public.battles where id = p_id;
  if not found or auth.uid() not in (b.p1_id, b.p2_id) then raise exception 'Not your battle'; end if;
  if b.status = 'live' and now() > b.starts_at + make_interval(secs => b.duration + 20) then
    perform public.settle_battle(p_id);
  end if;
  select * into b from public.battles where id = p_id;
  return row_to_json(b);
end $$;

revoke all on function public.find_battle(text), public.cancel_battle(bigint), public.submit_battle(bigint, int), public.finish_battle(bigint) from public, anon;
grant execute on function public.find_battle(text), public.cancel_battle(bigint), public.submit_battle(bigint, int), public.finish_battle(bigint) to authenticated;

-- Account deletion also clears ratings (they reference profiles).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  delete from public.claims where user_id = uid;
  delete from public.activities where user_id = uid;
  delete from public.ratings where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end $$;

-- ---------------------------------------------------------------------------
-- Fix: the second player could be put back in the queue alone.
-- find_battle is now safe to call twice (React runs effects twice in dev, and
-- a refresh repeats it): it hands back the battle you're already in. Waiting
-- players call it every 5 s, which sets seen_at; only players seen in the last
-- 15 s are matched, and an advisory lock runs one matchmaker at a time so two
-- players who tap together still find each other.
alter table public.battles add column if not exists seen_at timestamptz not null default now();

create or replace function public.find_battle(p_exercise text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me_name text; me_elo int;
  b public.battles;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if p_exercise not in ('squat', 'pushup') then raise exception 'Unknown exercise'; end if;
  select name into me_name from public.profiles where id = uid;
  if me_name is null then raise exception 'Create your profile first'; end if;

  perform pg_advisory_xact_lock(hashtext('find_battle:' || p_exercise));

  select * into b from public.battles
    where status = 'live' and exercise = p_exercise and uid in (p1_id, p2_id)
      and now() < starts_at + make_interval(secs => duration)
    order by starts_at desc limit 1;
  if found then return json_build_object('battle', row_to_json(b), 'now', now()); end if;

  insert into public.ratings (user_id, exercise) values (uid, p_exercise) on conflict do nothing;
  select elo into me_elo from public.ratings where user_id = uid and exercise = p_exercise;

  select * into b from public.battles
    where status = 'waiting' and exercise = p_exercise and p1_id = uid and seen_at > now() - interval '15 seconds'
    order by created_at desc limit 1;
  if found then
    update public.battles set seen_at = now() where id = b.id returning * into b;
    return json_build_object('battle', row_to_json(b), 'now', now());
  end if;

  update public.battles set status = 'cancelled' where p1_id = uid and status = 'waiting';

  select * into b from public.battles
    where status = 'waiting' and exercise = p_exercise and p1_id <> uid and seen_at > now() - interval '15 seconds'
    order by abs(p1_elo - me_elo), created_at
    limit 1 for update;

  if found then
    update public.battles set p2_id = uid, p2_name = me_name, p2_elo = me_elo, status = 'live',
      starts_at = now() + interval '10 seconds'
      where id = b.id returning * into b;
  else
    insert into public.battles (exercise, p1_id, p1_name, p1_elo)
      values (p_exercise, uid, me_name, me_elo) returning * into b;
  end if;
  return json_build_object('battle', row_to_json(b), 'now', now());
end $$;
