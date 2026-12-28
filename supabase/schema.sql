-- AntiApp Database Schema (Supabase Postgres)
-- Run this entire file inside Supabase Dashboard -> SQL Editor.
-- Security rule: RLS is enabled with NO public policies.
-- Only the Next.js server (using SUPABASE_SERVICE_ROLE_KEY) accesses these tables.

create table if not exists public.apps (
  id text primary key check (char_length(id) >= 12),
  template text not null check (template in ('bill_split', 'quick_vote', 'event_rsvp')),
  title text, -- cleared to NULL on annihilation
  config jsonb, -- cleared to NULL on annihilation (contains people, options, UPI ID, etc.)
  status text not null default 'active' check (status in ('active', 'annihilated')),
  destroy_style text not null default 'explosion' check (destroy_style in ('explosion', 'black_hole', 'glitch')),
  expires_at timestamptz not null,
  annihilated_at timestamptz,
  creator_key_hash text, -- cleared to NULL on annihilation
  created_at timestamptz not null default now()
);

create index if not exists idx_apps_status_expires
  on public.apps (status, expires_at);

create table if not exists public.entries (
  id text primary key,
  app_id text not null references public.apps(id) on delete cascade,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  entry_key_hash text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_entries_app_id
  on public.entries (app_id);

-- Prevents duplicate entries per person on bill splits / RSVPs when desired
-- (also enforced in server logic via entry_key_hash + app_id).

create table if not exists public.rate_limits (
  bucket text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

create index if not exists idx_rate_limits_reset
  on public.rate_limits (reset_at);

-- Lock down all tables: enable RLS with zero anon/authenticated policies.
alter table public.apps enable row level security;
alter table public.entries enable row level security;
alter table public.rate_limits enable row level security;

revoke all on table public.apps from anon, authenticated;
revoke all on table public.entries from anon, authenticated;
revoke all on table public.rate_limits from anon, authenticated;

-- Atomic annihilation helper function:
-- Deletes all entries and wipes title, config (including UPI ID), and creator_key_hash.
-- Keeps only id, template, status='annihilated', annihilated_at, and non-sensitive destroy_style
-- so polling viewers can play the matching destruction animation and show "Annihilated".
create or replace function public.annihilate_app(p_app_id text)
returns table (
  id text,
  status text,
  destroy_style text,
  annihilated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  delete from public.entries where app_id = p_app_id;

  return query
  update public.apps a
  set
    title = null,
    config = null,
    creator_key_hash = null,
    status = 'annihilated',
    annihilated_at = coalesce(a.annihilated_at, v_now)
  where a.id = p_app_id
  returning a.id, a.status, a.destroy_style, a.annihilated_at;
end;
$$;

-- Scheduled cleanup function: wipes all expired active apps + stale rate limit rows.
create or replace function public.cleanup_expired_apps()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_now timestamptz := now();
begin
  delete from public.entries e
  using public.apps a
  where e.app_id = a.id
    and a.status = 'active'
    and a.expires_at <= v_now;

  update public.apps
  set
    title = null,
    config = null,
    creator_key_hash = null,
    status = 'annihilated',
    annihilated_at = coalesce(annihilated_at, v_now)
  where status = 'active'
    and expires_at <= v_now;

  get diagnostics v_count = row_count;

  delete from public.rate_limits where reset_at <= v_now;

  return v_count;
end;
$$;

revoke all on function public.annihilate_app(text) from public, anon, authenticated;
revoke all on function public.cleanup_expired_apps() from public, anon, authenticated;

-- Atomic rate limit check & increment helper (works reliably across serverless instances).
create or replace function public.check_rate_limit(
  p_bucket text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_reset timestamptz := v_now + make_interval(secs => p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as rl (bucket, count, reset_at)
  values (p_bucket, 1, v_reset)
  on conflict (bucket) do update
  set
    count = case when rl.reset_at <= v_now then 1 else rl.count + 1 end,
    reset_at = case when rl.reset_at <= v_now then v_reset else rl.reset_at end
  returning count into v_count;

  return v_count <= p_max;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;

-- Optional: enable pg_cron in Supabase (Dashboard -> Database -> Extensions -> pg_cron)
-- and uncomment the lines below to wipe expired apps every 5 minutes automatically:
--
-- create extension if not exists pg_cron;
-- select cron.schedule(
--   'antiapp-cleanup-expired',
--   '*/5 * * * *',
--   $$select public.cleanup_expired_apps();$$
-- );
