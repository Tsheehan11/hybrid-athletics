-- Hybrid Athletics v2: one table per kind of record, one row per record.
-- Run once in the Supabase SQL editor. The v1 "docs" table is left alone: the app reads it
-- once to import old logs, and it stays as a backup.
--
-- Every table has the same sync columns:
--   user_id     owner (row-level security keeps each person's rows private)
--   id          client-made id (text), unique per user
--   updated_at  ms since epoch, set by the device that made the change (last write wins)
--   deleted     soft delete, so deletions sync to other devices

create table if not exists public.routines (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null default '',
  kind text not null default 'strength',
  gym boolean not null default false,
  load jsonb not null default '{}',
  sport text,
  template_id text,
  warm text,
  note text,
  stretches jsonb not null default '[]',
  items jsonb not null default '[]',
  position integer not null default 0,
  archived boolean not null default false,
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  unit text not null default 'reps',
  equipment text not null default 'bodyweight',
  weighted boolean not null default false,
  side boolean not null default false,
  groups text[] not null default '{}',
  easier text[] not null default '{}',
  harder text[] not null default '{}',
  other text[] not null default '{}',
  inc numeric,
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  routine_id text,
  title text not null default '',
  where_at text not null default 'home',
  load jsonb not null default '{}',
  kind text not null default 'strength',
  started_at bigint,
  ended_at bigint,
  minutes integer,
  effort text,
  entries jsonb not null default '[]',
  suggested text,
  source text,
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.sets (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  session_id text not null,
  entry_id text not null,
  idx integer not null default 0,
  weight numeric,
  reps integer,
  seconds integer,
  done boolean not null default false,
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.sport_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  sport text not null,
  minutes numeric,
  distance numeric,
  grade text,
  effort text,
  notes text,
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  quests jsonb not null default '{}',
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.meta (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  profile jsonb,
  settings jsonb not null default '{}',
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);

do $$
declare t text;
begin
  foreach t in array array['routines','exercises','sessions','sets','sport_sessions','days','meta'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_updated', t);
  end loop;
end $$;

create index if not exists sets_session on public.sets (user_id, session_id);
create index if not exists sessions_date on public.sessions (user_id, date);
