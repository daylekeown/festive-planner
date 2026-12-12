-- Festive Planner database. Safe to run more than once.

create table if not exists public.items (
  id text primary key,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists items_kind_idx on public.items (kind);

alter table public.items enable row level security;
drop policy if exists "signed-in users share everything" on public.items;
create policy "signed-in users share everything" on public.items
  for all to authenticated using (true) with check (true);

-- Server settings (e.g. the public key phones use for notifications).
create table if not exists public.app_config (
  key text primary key,
  value text not null,
  is_public boolean not null default false
);
alter table public.app_config enable row level security;
drop policy if exists "signed-in users read public config" on public.app_config;
create policy "signed-in users read public config" on public.app_config
  for select to authenticated using (is_public);

revoke all on public.items from anon;
revoke all on public.app_config from anon;
grant select, insert, update, delete on public.items to authenticated;
grant select on public.app_config to authenticated;
grant all on public.items to service_role;
grant all on public.app_config to service_role;

-- Live updates between phones
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'items'
  ) then
    alter publication supabase_realtime add table public.items;
  end if;
end $$;
