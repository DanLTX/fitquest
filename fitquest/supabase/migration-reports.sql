-- FitQuest: community reports (safety hazards + wildlife sightings).
-- Paste into Supabase > SQL Editor and run once. Until then the app keeps
-- reports on the device, so nothing breaks.

create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  township    text not null,              -- e.g. 'elmina' (see src/lib/townships.js)
  precinct    text,
  kind        text not null check (kind in ('hazard', 'wildlife')),
  category    text not null,              -- e.g. 'streetlight', 'water', 'bird'
  note        text check (char_length(note) <= 200),
  lat         double precision,
  lng         double precision,
  status      text not null default 'open' check (status in ('open', 'in_progress', 'fixed')),
  created_at  timestamptz not null default now()
);

create index if not exists reports_township_created_idx on public.reports (township, created_at desc);

alter table public.reports enable row level security;

-- Any signed-in resident can see reports (they are shown on the township map).
drop policy if exists "reports readable by signed-in users" on public.reports;
create policy "reports readable by signed-in users"
  on public.reports for select to authenticated using (true);

-- Residents can only file reports as themselves.
drop policy if exists "residents insert own reports" on public.reports;
create policy "residents insert own reports"
  on public.reports for insert to authenticated with check (auth.uid() = user_id);

-- Optional: live map updates
-- alter publication supabase_realtime add table public.reports;

-- Profiles now store home as '<township_id>/<precinct>', e.g. 'elmina/Elmina West'.
-- Existing 'Block A' style values fall back to City of Elmina in the app.
