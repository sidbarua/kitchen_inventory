-- Shared kitchen dataset. RLS is the authorization boundary; client UI checks are not security.
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('manager', 'user')),
  created_at timestamptz not null default now()
);

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.user_profiles where user_id = (select auth.uid())
$$;
revoke all on function private.current_user_role() from public, anon;
grant execute on function private.current_user_role() to authenticated;

create table if not exists public.inventory (
  id text primary key,
  record jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.transactions (id text primary key, record jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.shopping_list (id text primary key, record jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.activity_logs (id text primary key, record jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.import_batches (id text primary key, record jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.categories (id text primary key, record jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.locations (id text primary key, record jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.app_settings (id text primary key, record jsonb not null, updated_at timestamptz not null default now());

alter table public.user_profiles enable row level security;
create policy "Users can read own profile; managers can read all" on public.user_profiles
  for select to authenticated using (user_id = (select auth.uid()) or (select private.current_user_role()) = 'manager');
create policy "Managers can manage profiles" on public.user_profiles
  for all to authenticated using ((select private.current_user_role()) = 'manager')
  with check ((select private.current_user_role()) = 'manager');

do $$
declare table_name text;
begin
  foreach table_name in array array['inventory','transactions','shopping_list','activity_logs','import_batches','categories','locations','app_settings'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy "App users can read %1$I" on public.%1$I for select to authenticated using ((select private.current_user_role()) in (''user'', ''manager''))', table_name);
    execute format('create policy "App users can write %1$I" on public.%1$I for insert to authenticated with check ((select private.current_user_role()) in (''user'', ''manager''))', table_name);
    execute format('create policy "App users can update %1$I" on public.%1$I for update to authenticated using ((select private.current_user_role()) in (''user'', ''manager'')) with check ((select private.current_user_role()) in (''user'', ''manager''))', table_name);
    -- Normal app deletion updates inventory.record.deletedAt (soft delete); only managers get SQL DELETE.
    execute format('create policy "Managers can hard delete %1$I" on public.%1$I for delete to authenticated using ((select private.current_user_role()) = ''manager'')', table_name);
  end loop;
end $$;

-- Shopping-list removals are intentional hard deletes by any provisioned app user.
drop policy if exists "Managers can hard delete shopping_list" on public.shopping_list;
create policy "Authenticated users can delete shopping_list" on public.shopping_list
  for delete to authenticated using (true);

-- Enable shared live refresh notifications for the app's records.
do $$
declare table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['inventory','transactions','shopping_list','activity_logs','import_batches','categories','locations','app_settings'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end $$;

grant select, insert, update, delete on public.user_profiles to authenticated;
grant select, insert, update, delete on public.inventory, public.transactions, public.shopping_list,
  public.activity_logs, public.import_batches, public.categories, public.locations, public.app_settings to authenticated;
revoke all on public.user_profiles, public.inventory, public.transactions, public.shopping_list,
  public.activity_logs, public.import_batches, public.categories, public.locations, public.app_settings from anon;

-- Bootstrap the first manager manually in the Supabase SQL editor after creating that Auth user:
-- insert into public.user_profiles (user_id, role)
-- select id, 'manager' from auth.users where email = 'YOUR_MANAGER_EMAIL';
