-- FitQuest social posts: residents write a post (text, optional photo) that
-- every township can see, and neighbours cheer it.
-- Already applied to the project; kept here so the schema is in the repo.

create table if not exists public.posts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  township   text not null,
  body       text not null check (char_length(body) between 1 and 280),
  photo_url  text,
  created_at timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_user_id_idx on public.posts (user_id);

create table if not exists public.post_cheers (
  post_id    bigint not null references public.posts (id) on delete cascade,
  user_id    uuid   not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_cheers_user_id_idx on public.post_cheers (user_id);

alter table public.posts enable row level security;
alter table public.post_cheers enable row level security;

create policy "posts readable" on public.posts for select to authenticated using (true);
create policy "post as yourself" on public.posts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "delete own post" on public.posts for delete to authenticated using ((select auth.uid()) = user_id);

create policy "post cheers readable" on public.post_cheers for select to authenticated using (true);
create policy "cheer post as yourself" on public.post_cheers for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "remove own post cheer" on public.post_cheers for delete to authenticated using ((select auth.uid()) = user_id);

-- Photos: a public bucket (anyone with a photo's link can view it), 5 MB images only.
-- Residents can only upload into, and delete from, their own folder: <user id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "upload own post photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own post photos" on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
