create or replace function public.vila_claim_jobs(p_limit integer default 10)
returns setof public.vila_jobs
language sql
security invoker
set search_path=public,pg_temp
as $$
  update public.vila_jobs
  set status='sending'
  where id in (
    select id from public.vila_jobs
    where status='pending' and due_at<=now()
    order by due_at
    for update skip locked
    limit least(greatest(p_limit,1),20)
  )
  returning *;
$$;
revoke all on function public.vila_claim_jobs(integer) from public,anon,authenticated;
grant execute on function public.vila_claim_jobs(integer) to service_role;

create or replace function public.vila_route_instagram(p_inbox uuid)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare
  m public.vila_inbox;
  r public.vila_flow_runs;
  f public.vila_flows;
  idx integer;
  expected text;
  answer text;
begin
  select * into m from public.vila_inbox
  where id=p_inbox and kind='message' and channel='Instagram'
    and received_at<=now() and received_at>now()-interval '24 hours';
  if not found then return null; end if;

  perform pg_advisory_xact_lock(hashtext(m.external_id));
  insert into public.vila_auto_attempts(inbox_id)
  values(p_inbox) on conflict do nothing;

  select * into r from public.vila_flow_runs
  where external_id=m.external_id
    and updated_at>now()-interval '24 hours';

  if found then
    select * into f from public.vila_flows where id=r.flow_id;
    idx:=r.next_step;
    expected:=coalesce(f.steps->(idx-1)->>'expect','');
    if expected<>'' and position(lower(expected) in lower(m.text))=0 then return null; end if;
  else
    select * into f from public.vila_flows
    where channel='Instagram' and trigger='Mensagem'
      and position(lower(keyword) in lower(m.text))>0
    order by created_at desc limit 1;
    if not found then return null; end if;
    idx:=0;
  end if;

  answer:=f.steps->idx->>'reply';
  if answer is null then return null; end if;

  if idx+1<jsonb_array_length(f.steps) then
    insert into public.vila_flow_runs(external_id,flow_id,next_step,updated_at)
    values(m.external_id,f.id,idx+1,now())
    on conflict(external_id) do update set
      flow_id=excluded.flow_id,next_step=excluded.next_step,updated_at=now();
  else
    delete from public.vila_flow_runs where external_id=m.external_id;
  end if;

  return jsonb_build_object('recipient',m.external_id,'text',replace(answer,'{nome}',m.name));
end;
$$;
revoke all on function public.vila_route_instagram(uuid) from public,anon,authenticated;
grant execute on function public.vila_route_instagram(uuid) to service_role;
