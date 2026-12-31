-- Run once in the Supabase SQL Editor for a new Borgao project.
create extension if not exists pgcrypto;

-- Public character cards: safe fields that signed-in travellers can see.
create table if not exists public.characters (
  id uuid primary key references auth.users (id) on delete cascade,
  character_name text not null check (char_length(trim(character_name)) between 2 and 24),
  trait text not null default 'curious' check (trait in ('curious', 'dreamer', 'maker', 'quiet')),
  current_location text not null default 'moonwake-pier' check (current_location in ('moonwake-pier', 'lantern-market', 'paper-grove')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists characters_character_name_ci_unique
  on public.characters (lower(character_name));

-- Private inventory and NPC conversations: each traveller can read/write only their own row.
create table if not exists public.character_state (
  id uuid primary key references public.characters (id) on delete cascade,
  inventory text[] not null default '{}',
  journal text[] not null default '{}',
  npc_bonds jsonb not null default '{}'::jsonb,
  npc_history jsonb not null default '{}'::jsonb,
  npc_choices jsonb not null default '{}'::jsonb
);

create table if not exists public.world_updates (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.characters (id) on delete cascade,
  location text not null check (location in ('moonwake-pier', 'lantern-market', 'paper-grove')),
  kind text not null default 'note' check (kind in ('arrival', 'note', 'discovery')),
  body text not null check (char_length(trim(body)) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists world_updates_created_at_idx on public.world_updates (created_at desc);

create table if not exists public.world_contributions (
  id uuid primary key default gen_random_uuid(),
  event_slug text not null check (event_slug in ('first-light')),
  author_id uuid not null references public.characters (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_slug, author_id)
);
create index if not exists world_contributions_event_idx on public.world_contributions (event_slug, created_at);

alter table public.characters enable row level security;
alter table public.character_state enable row level security;
alter table public.world_updates enable row level security;
alter table public.world_contributions enable row level security;

grant select, insert, update on public.characters to authenticated;
grant select, insert, update on public.character_state to authenticated;
grant select, insert, delete on public.world_updates to authenticated;
grant select, insert on public.world_contributions to authenticated;

drop policy if exists "Signed in travellers can view characters" on public.characters;
create policy "Signed in travellers can view characters"
  on public.characters for select to authenticated using (true);
drop policy if exists "Travellers create their own character" on public.characters;
create policy "Travellers create their own character"
  on public.characters for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Travellers update their own character" on public.characters;
create policy "Travellers update their own character"
  on public.characters for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Travellers read their own private state" on public.character_state;
create policy "Travellers read their own private state"
  on public.character_state for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Travellers create their own private state" on public.character_state;
create policy "Travellers create their own private state"
  on public.character_state for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Travellers update their own private state" on public.character_state;
create policy "Travellers update their own private state"
  on public.character_state for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Signed in travellers can read world updates" on public.world_updates;
create policy "Signed in travellers can read world updates"
  on public.world_updates for select to authenticated using (true);
drop policy if exists "Travellers leave their own updates" on public.world_updates;
create policy "Travellers leave their own updates"
  on public.world_updates for insert to authenticated with check ((select auth.uid()) = author_id);
drop policy if exists "Travellers remove their own updates" on public.world_updates;
create policy "Travellers remove their own updates"
  on public.world_updates for delete to authenticated using ((select auth.uid()) = author_id);

drop policy if exists "Signed in travellers can view shared contributions" on public.world_contributions;
create policy "Signed in travellers can view shared contributions"
  on public.world_contributions for select to authenticated using (true);
drop policy if exists "Travellers contribute once to a shared event" on public.world_contributions;
create policy "Travellers contribute once to a shared event"
  on public.world_contributions for insert to authenticated with check ((select auth.uid()) = author_id);

-- Enables the live Recent Traces feed.
do $$
begin
  alter publication supabase_realtime add table public.world_updates;
exception when duplicate_object then
  null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.world_contributions;
exception when duplicate_object then
  null;
end $$;
