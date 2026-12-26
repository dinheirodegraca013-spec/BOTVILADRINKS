begin;
create table if not exists public.vila_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  venue text not null default '',
  flyer_url text not null default '',
  capacity integer,
  status text not null default 'published' check(status in ('draft','published','closed')),
  created_at timestamptz not null default now()
);
create table if not exists public.vila_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.vila_events(id) on delete cascade,
  contact_id uuid references public.vila_contacts(id) on delete set null,
  name text not null,
  address text not null default '',
  source text not null default 'panel',
  status text not null default 'confirmed' check(status in ('confirmed','cancelled','checked_in')),
  created_at timestamptz not null default now(),
  unique(event_id,address)
);
alter table public.vila_events enable row level security;
alter table public.vila_rsvps enable row level security;
revoke all on public.vila_events,public.vila_rsvps from anon,authenticated;
grant select,insert,update on public.vila_events,public.vila_rsvps to authenticated;
grant all on public.vila_events,public.vila_rsvps to service_role;
drop policy if exists vila_events_admin on public.vila_events;
create policy vila_events_admin on public.vila_events for all to authenticated
using (exists(select 1 from public.vila_admins where user_id=(select auth.uid())))
with check (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
drop policy if exists vila_rsvps_admin on public.vila_rsvps;
create policy vila_rsvps_admin on public.vila_rsvps for all to authenticated
using (exists(select 1 from public.vila_admins where user_id=(select auth.uid())))
with check (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
commit;
