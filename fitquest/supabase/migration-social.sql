-- FitQuest social layer: cheers on activities, and group walks at parks.
-- Already applied to the project; kept here so the schema is in the repo.

create table if not exists public.cheers (
  activity_id bigint not null references public.activities (id) on delete cascade,
  user_id     uuid   not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (activity_id, user_id)
);
create index if not exists cheers_user_id_idx on public.cheers (user_id);

create table if not exists public.meetups (
  id         bigint generated always as identity primary key,
  host_id    uuid not null references auth.users (id) on delete cascade,
  host_name  text not null check (char_length(host_name) between 1 and 60),
  township   text not null,
  park       text not null,
  title      text not null check (char_length(title) between 1 and 80),
  kind       text not null check (kind in ('walk', 'run', 'workout')),
  starts_at  timestamptz not null,
  capacity   int  not null default 20 check (capacity between 2 and 100),
  created_at timestamptz not null default now()
);
create index if not exists meetups_township_starts_idx on public.meetups (township, starts_at);
create index if not exists meetups_host_id_idx on public.meetups (host_id);

create table if not exists public.meetup_members (
  meetup_id bigint not null references public.meetups (id) on delete cascade,
  user_id   uuid   not null references auth.users (id) on delete cascade,
  name      text   not null check (char_length(name) between 1 and 60),
  joined_at timestamptz not null default now(),
  primary key (meetup_id, user_id)
);
create index if not exists meetup_members_user_id_idx on public.meetup_members (user_id);

alter table public.cheers enable row level security;
alter table public.meetups enable row level security;
alter table public.meetup_members enable row level security;

create policy "cheers readable" on public.cheers for select to authenticated using (true);
create policy "cheer as yourself" on public.cheers for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "remove own cheer" on public.cheers for delete to authenticated using ((select auth.uid()) = user_id);

create policy "meetups readable" on public.meetups for select to authenticated using (true);
create policy "host as yourself" on public.meetups for insert to authenticated with check ((select auth.uid()) = host_id);
create policy "host cancels own" on public.meetups for delete to authenticated using ((select auth.uid()) = host_id);

create policy "members readable" on public.meetup_members for select to authenticated using (true);
create policy "join as yourself" on public.meetup_members for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "leave as yourself" on public.meetup_members for delete to authenticated using ((select auth.uid()) = user_id);
