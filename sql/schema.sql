-- Execute apenas em um projeto Supabase novo dedicado ao Vila Drinks.
begin;
create table if not exists public.vila_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.vila_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null, address text not null,
  channel text not null check (channel in ('Instagram','Facebook','WhatsApp')),
  consent boolean not null default false, consent_source text not null default '',
  tags text not null default '', created_at timestamptz not null default now(),
  unique(channel,address)
);
create table if not exists public.vila_campaigns (
  id uuid primary key default gen_random_uuid(), title text not null, message text not null,
  channel text not null check (channel in ('Instagram','Facebook','WhatsApp')),
  tag text not null default '', flyer_url text not null default '',
  scheduled_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.vila_flows (
  id uuid primary key default gen_random_uuid(), title text not null, channel text not null,
  trigger text not null, keyword text not null, steps jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.vila_inbox (
  id uuid primary key default gen_random_uuid(), channel text not null,
  external_id text not null, event_id text unique, name text not null default 'Contato',
  kind text not null, text text not null default '', reply text not null default '',
  received_at timestamptz, created_at timestamptz not null default now()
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
alter table public.vila_admins enable row level security;
revoke all on public.vila_admins from anon, authenticated;
grant select on public.vila_admins to authenticated;
drop policy if exists vila_admin_self on public.vila_admins;
create policy vila_admin_self on public.vila_admins for select to authenticated using (user_id=(select auth.uid()));
do $$
declare t text;
begin
  foreach t in array array['vila_contacts','vila_campaigns','vila_flows','vila_inbox','vila_previews','vila_send_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant select,insert,update on public.%I to authenticated',t);
    execute format('drop policy if exists vila_admin_access on public.%I',t);
    execute format('create policy vila_admin_access on public.%I for all to authenticated using (exists (select 1 from public.vila_admins a where a.user_id=(select auth.uid()))) with check (exists (select 1 from public.vila_admins a where a.user_id=(select auth.uid())))',t);
  end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('vila-flyers','vila-flyers',true,3000000,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists vila_flyer_insert on storage.objects;
create policy vila_flyer_insert on storage.objects for insert to authenticated
with check (bucket_id='vila-flyers' and exists (select 1 from public.vila_admins a where a.user_id=(select auth.uid())));
commit;
-- Após criar o usuário administrador no Supabase Auth, execute separadamente
-- insert into public.vila_admins(user_id) values ('UUID_DO_USUARIO');

-- Fila de campanhas do Instagram. Cada contato precisa de autorização e mensagem recebida.
create table if not exists public.vila_jobs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.vila_campaigns(id),
  contact_id uuid not null references public.vila_contacts(id),
  inbox_id uuid not null references public.vila_inbox(id),
  message text not null, flyer_url text not null default '',
  due_at timestamptz not null, status text not null default 'pending'
    check(status in ('pending','sending','sent','skipped','failed','uncertain')),
  result text not null default '', created_at timestamptz not null default now(),
  unique(campaign_id,contact_id)
);
create index if not exists vila_jobs_due on public.vila_jobs(status,due_at);
alter table public.vila_jobs enable row level security;
revoke all on public.vila_jobs from anon, authenticated;
grant select on public.vila_jobs to authenticated;
drop policy if exists vila_jobs_read on public.vila_jobs;
create policy vila_jobs_read on public.vila_jobs for select to authenticated
using (exists(select 1 from public.vila_admins a where a.user_id=(select auth.uid())));
grant all on public.vila_jobs to service_role;

-- A fila só pode ser preparada por administradores autenticados.
create or replace function public.vila_queue_instagram(p_campaign uuid)
returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare n integer;
begin
  if not exists(select 1 from public.vila_admins where user_id=auth.uid()) then
    raise exception 'Acesso negado';
  end if;
  if not exists(select 1 from public.vila_campaigns where id=p_campaign and channel='Instagram') then
    raise exception 'Campanha Instagram não encontrada';
  end if;
  with eligible as (
    select c.id as contact_id, i.id as inbox_id, c.name, k.message, k.flyer_url
    from public.vila_campaigns k
    join public.vila_contacts c on c.channel='Instagram' and c.consent and c.consent_source<>''
    join lateral (
      select id from public.vila_inbox i where i.channel='Instagram' and i.kind='message'
        and i.external_id=c.address and i.received_at<=now() and i.received_at>now()-interval '24 hours'
      order by i.received_at desc limit 1
    ) i on true
    where k.id=p_campaign and (k.tag='' or exists(
      select 1 from unnest(string_to_array(c.tags,',')) t where lower(trim(t))=lower(k.tag)))
  ), ranked as (
    select *,row_number() over(order by contact_id)-1 as idx,count(*) over() as total from eligible
  )
  insert into public.vila_jobs(campaign_id,contact_id,inbox_id,message,flyer_url,due_at)
  select p_campaign,contact_id,inbox_id,replace(message,'{nome}',split_part(trim(name),' ',1)),
    flyer_url,greatest(now(),coalesce((select scheduled_at from public.vila_campaigns where id=p_campaign),now()))+interval '48 hours' * (idx::double precision / greatest(total,1))
  from ranked on conflict(campaign_id,contact_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
-- A função acima executa com privilégios do usuário. Para inserir na fila,
-- concedemos INSERT com política limitada aos administradores.
grant insert on public.vila_jobs to authenticated;
drop policy if exists vila_jobs_insert on public.vila_jobs;
create policy vila_jobs_insert on public.vila_jobs for insert to authenticated
with check (exists(select 1 from public.vila_admins a where a.user_id=(select auth.uid())));
revoke all on function public.vila_queue_instagram(uuid) from public,anon;
grant execute on function public.vila_queue_instagram(uuid) to authenticated;

-- Reserva atomicamente um lote. Apenas o servidor pode chamar.
create or replace function public.vila_claim_jobs(p_limit integer default 10)
returns setof public.vila_jobs language sql security invoker set search_path=public,pg_temp as $$
  update public.vila_jobs set status='sending'
  where id in (
    select id from public.vila_jobs where status='pending' and due_at<=now()
    order by due_at for update skip locked limit least(greatest(p_limit,1),20)
  ) returning *;
$$;
revoke all on function public.vila_claim_jobs(integer) from public,anon,authenticated;
grant execute on function public.vila_claim_jobs(integer) to service_role;
grant all on public.vila_contacts,public.vila_campaigns,public.vila_flows,public.vila_inbox,public.vila_previews,public.vila_send_log to service_role;

-- Eventos reais só entram pelo webhook autenticado. O painel pode inserir simulações.
revoke insert,update on public.vila_inbox from authenticated;
grant insert on public.vila_inbox to authenticated;
drop policy if exists vila_admin_access on public.vila_inbox;
create policy vila_inbox_read on public.vila_inbox for select to authenticated
using (exists(select 1 from public.vila_admins a where a.user_id=(select auth.uid())));
create policy vila_inbox_simulate on public.vila_inbox for insert to authenticated
with check (kind='simulation' and exists(select 1 from public.vila_admins a where a.user_id=(select auth.uid())));

-- Estado de conversas automáticas. Acesso exclusivo do servidor.
create table if not exists public.vila_flow_runs (
  external_id text primary key, flow_id uuid not null references public.vila_flows(id),
  next_step integer not null, updated_at timestamptz not null default now()
);
create table if not exists public.vila_auto_attempts (
  inbox_id uuid primary key references public.vila_inbox(id), status text not null default 'uncertain',
  created_at timestamptz not null default now()
);
alter table public.vila_flow_runs enable row level security;
alter table public.vila_auto_attempts enable row level security;
revoke all on public.vila_flow_runs,public.vila_auto_attempts from anon,authenticated;
grant all on public.vila_flow_runs,public.vila_auto_attempts to service_role;
create or replace function public.vila_route_instagram(p_inbox uuid)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare m public.vila_inbox; r public.vila_flow_runs; f public.vila_flows;
  idx integer; expected text; answer text;
begin
  select * into m from public.vila_inbox where id=p_inbox and kind='message' and channel='Instagram'
    and received_at<=now() and received_at>now()-interval '24 hours';
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtext(m.external_id));
  insert into public.vila_auto_attempts(inbox_id) values(p_inbox) on conflict do nothing;
  if not found then return null; end if;
  select * into r from public.vila_flow_runs where external_id=m.external_id and updated_at>now()-interval '24 hours';
  if found then
    select * into f from public.vila_flows where id=r.flow_id;
    idx:=r.next_step;
    expected:=coalesce(f.steps->(idx-1)->>'expect','');
    if expected<>'' and position(lower(expected) in lower(m.text))=0 then return null; end if;
  else
    select * into f from public.vila_flows where channel='Instagram' and trigger='Mensagem'
      and position(lower(keyword) in lower(m.text))>0 order by created_at desc limit 1;
    if not found then return null; end if;
    idx:=0;
  end if;
  answer:=f.steps->idx->>'reply';
  if answer is null then return null; end if;
  if idx+1<jsonb_array_length(f.steps) then
    insert into public.vila_flow_runs(external_id,flow_id,next_step,updated_at)
    values(m.external_id,f.id,idx+1,now())
    on conflict(external_id) do update set flow_id=excluded.flow_id,next_step=excluded.next_step,updated_at=now();
  else
    delete from public.vila_flow_runs where external_id=m.external_id;
  end if;
  return jsonb_build_object('recipient',m.external_id,'text',replace(answer,'{nome}',m.name));
end $$;
revoke all on function public.vila_route_instagram(uuid) from public,anon,authenticated;
grant execute on function public.vila_route_instagram(uuid) to service_role;

-- Registro de tentativa antes de enviar um modelo WhatsApp.
create table if not exists public.vila_manual_sends (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.vila_campaigns(id),
  contact_id uuid not null references public.vila_contacts(id),
  status text not null default 'uncertain', created_at timestamptz not null default now(),
  unique(campaign_id,contact_id)
);
alter table public.vila_manual_sends enable row level security;
revoke all on public.vila_manual_sends from anon,authenticated;
grant select,insert,update on public.vila_manual_sends to authenticated;
grant all on public.vila_manual_sends to service_role;
create policy vila_manual_admin on public.vila_manual_sends for all to authenticated
using (exists(select 1 from public.vila_admins a where a.user_id=(select auth.uid())))
with check (exists(select 1 from public.vila_admins a where a.user_id=(select auth.uid())));
