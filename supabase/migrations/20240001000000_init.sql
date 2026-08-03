 
create table public.profiles (
  id              uuid primary key default gen_random_uuid(),
  odoo_user_id    integer unique not null,
  email           text,
  display_name    text,
  created_at      timestamptz default now()
);

-- RLS off for local dev, enable per-table in production
alter table public.profiles enable row level security;

create policy "worker_only" on public.profiles
  using (true);   -- tighten this in production