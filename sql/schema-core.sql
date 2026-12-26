begin;

create table if not exists public.vila_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.vila_contacts (
  id uuid primary key default gen_random_uuid(), name text not null,
  address text not null, channel text not null check (channel in ('Instagram','Facebook','WhatsApp')),
  consent boolean not null default false, consent_source text not null default '',
  tags text not null default '', created_at timestamptz not null default now(), unique(channel,address)
);
create table if not exists public.vila_campaigns (
  id uuid primary key default gen_random_uuid(), title text not null, message text not null,
  channel text not null check (channel in ('Instagram','Facebook','WhatsApp')),
  tag text not null default '', flyer_url text not null default '', scheduled_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.vila_flows (
  id uuid primary key default gen_random_uuid(), title text not null, channel text not null,
  trigger text not null, keyword text not null, steps jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.vila_inbox (
  id uuid primary key default gen_random_uuid(), channel text not null, external_id text not null,
  event_id text unique, name text not null default 'Contato', kind text not null,
  text text not null default '', reply text not null default '', received_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.vila_previews (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.vila_campaigns(id),
  contact_id uuid not null references public.vila_contacts(id), message text not null,
  created_at timestamptz not null default now(), unique(campaign_id,contact_id)
);
create table if not exists public.vila_send_log (
  id uuid primary key default gen_random_uuid(), inbox_id uuid not null references public.vila_inbox(id),
  channel text not null, provider_id text not null, sent_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.vila_jobs (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.vila_campaigns(id),
  contact_id uuid not null references public.vila_contacts(id), inbox_id uuid not null references public.vila_inbox(id),
  message text not null, flyer_url text not null default '', due_at timestamptz not null,
  status text not null default 'pending' check(status in ('pending','sending','sent','skipped','failed','uncertain')),
  result text not null default '', created_at timestamptz not null default now(), unique(campaign_id,contact_id)
);
create table if not exists public.vila_flow_runs (
  external_id text primary key, flow_id uuid not null references public.vila_flows(id),
  next_step integer not null, updated_at timestamptz not null default now()
);
create table if not exists public.vila_auto_attempts (
  inbox_id uuid primary key references public.vila_inbox(id), status text not null default 'uncertain',
  created_at timestamptz not null default now()
);
create table if not exists public.vila_manual_sends (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.vila_campaigns(id),
  contact_id uuid not null references public.vila_contacts(id), status text not null default 'uncertain',
  created_at timestamptz not null default now(), unique(campaign_id,contact_id)
);

alter table public.vila_admins enable row level security;
revoke all on public.vila_admins from anon,authenticated;
grant select on public.vila_admins to authenticated;
drop policy if exists vila_admin_self on public.vila_admins;
create policy vila_admin_self on public.vila_admins for select to authenticated
using (user_id=(select auth.uid()));

alter table public.vila_contacts enable row level security;
alter table public.vila_campaigns enable row level security;
alter table public.vila_flows enable row level security;
alter table public.vila_inbox enable row level security;
alter table public.vila_previews enable row level security;
alter table public.vila_send_log enable row level security;
alter table public.vila_jobs enable row level security;
alter table public.vila_flow_runs enable row level security;
alter table public.vila_auto_attempts enable row level security;
alter table public.vila_manual_sends enable row level security;

revoke all on public.vila_contacts,public.vila_campaigns,public.vila_flows,public.vila_inbox,public.vila_previews,public.vila_send_log,public.vila_jobs,public.vila_flow_runs,public.vila_auto_attempts,public.vila_manual_sends from anon,authenticated;
grant select,insert,update on public.vila_contacts,public.vila_campaigns,public.vila_flows,public.vila_previews,public.vila_manual_sends to authenticated;
grant select on public.vila_inbox,public.vila_jobs to authenticated;
grant all on public.vila_contacts,public.vila_campaigns,public.vila_flows,public.vila_inbox,public.vila_previews,public.vila_send_log,public.vila_jobs,public.vila_flow_runs,public.vila_auto_attempts,public.vila_manual_sends to service_role;

drop policy if exists vila_contacts_admin on public.vila_contacts;
create policy vila_contacts_admin on public.vila_contacts for all to authenticated using (exists(select 1 from public.vila_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
drop policy if exists vila_campaigns_admin on public.vila_campaigns;
create policy vila_campaigns_admin on public.vila_campaigns for all to authenticated using (exists(select 1 from public.vila_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
drop policy if exists vila_flows_admin on public.vila_flows;
create policy vila_flows_admin on public.vila_flows for all to authenticated using (exists(select 1 from public.vila_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
drop policy if exists vila_inbox_read on public.vila_inbox;
create policy vila_inbox_read on public.vila_inbox for select to authenticated using (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
drop policy if exists vila_jobs_read on public.vila_jobs;
create policy vila_jobs_read on public.vila_jobs for select to authenticated using (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));
drop policy if exists vila_manual_admin on public.vila_manual_sends;
create policy vila_manual_admin on public.vila_manual_sends for all to authenticated using (exists(select 1 from public.vila_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.vila_admins where user_id=(select auth.uid())));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('vila-flyers','vila-flyers',true,3000000,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists vila_flyer_insert on storage.objects;
create policy vila_flyer_insert on storage.objects for insert to authenticated
with check (bucket_id='vila-flyers' and exists(select 1 from public.vila_admins where user_id=(select auth.uid())));

insert into public.vila_admins(user_id)
values ('08484a15-869a-4651-a180-9958e22894ce')
on conflict(user_id) do nothing;

commit;
