-- ============================================================================
-- UmbraOS — Supabase schema (auth + profiles + optional vault sync)
--
-- How to run:  Supabase Dashboard → SQL Editor → paste this whole file → Run.
-- Then follow the Auth settings in SUPABASE.md (email provider, site URL).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PROFILES — one row per authenticated user, auto-created on sign-up
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Auto-create a profile row whenever a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. VAULT SYNC — optional encrypted payloads synced to the account
--    (only written if the client chooses to sync; nothing is stored by default)
-- ----------------------------------------------------------------------------
create table if not exists public.vault_syncs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  payload    jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists vault_syncs_user_created_idx
  on public.vault_syncs (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY — users can only touch their own rows
-- ----------------------------------------------------------------------------
alter table public.profiles    enable row level security;
alter table public.vault_syncs enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

drop policy if exists "vault_syncs_select_own" on public.vault_syncs;
create policy "vault_syncs_select_own" on public.vault_syncs
  for select using (auth.uid() = user_id);

drop policy if exists "vault_syncs_insert_own" on public.vault_syncs;
create policy "vault_syncs_insert_own" on public.vault_syncs
  for insert with check (auth.uid() = user_id);

drop policy if exists "vault_syncs_delete_own" on public.vault_syncs;
create policy "vault_syncs_delete_own" on public.vault_syncs
  for delete using (auth.uid() = user_id);
