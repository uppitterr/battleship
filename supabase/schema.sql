-- MVP schema. This intentionally uses permissive policies for quick prototyping.
-- Before a public launch, replace these with secure RPC functions and per-room access control.
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_name text not null,
  guest_name text,
  host_board jsonb not null,
  guest_board jsonb,
  host_shots jsonb not null default '[]'::jsonb,
  guest_shots jsonb not null default '[]'::jsonb,
  status text not null default 'waiting' check (status in ('waiting','setup','playing','finished')),
  turn text not null default 'host',
  created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;
drop policy if exists "prototype read rooms" on public.rooms;
drop policy if exists "prototype create rooms" on public.rooms;
drop policy if exists "prototype update rooms" on public.rooms;
create policy "prototype read rooms" on public.rooms for select using (true);
create policy "prototype create rooms" on public.rooms for insert with check (true);
create policy "prototype update rooms" on public.rooms for update using (true) with check (true);
alter publication supabase_realtime add table public.rooms;
