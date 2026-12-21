-- FitQuest replies: residents can reply to any post or shared walk in the feed.
-- Already applied to the project; kept here so the schema is in the repo.

create table if not exists public.replies (
  id          bigint generated always as identity primary key,
  post_id     bigint references public.posts (id) on delete cascade,
  activity_id bigint references public.activities (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  body        text not null check (char_length(body) between 1 and 280),
  created_at  timestamptz not null default now(),
  check ((post_id is null) <> (activity_id is null))  -- exactly one target
);
create index if not exists replies_post_idx on public.replies (post_id, created_at);
create index if not exists replies_activity_idx on public.replies (activity_id, created_at);
create index if not exists replies_user_idx on public.replies (user_id);

alter table public.replies enable row level security;

create policy "replies readable" on public.replies
  for select to authenticated using (true);

create policy "reply as yourself" on public.replies
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Delete your own reply, or any reply on your own post or walk.
create policy "delete own or on own post" on public.replies
  for delete to authenticated using (
    (select auth.uid()) = user_id
    or exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid()))
    or exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid()))
  );
