create or replace function public.vila_queue_instagram(p_campaign uuid)
returns integer
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare
  n integer;
begin
  if not exists (
    select 1 from public.vila_admins where user_id=auth.uid()
  ) then
    raise exception 'Acesso negado';
  end if;

  if not exists (
    select 1 from public.vila_campaigns
    where id=p_campaign and channel='Instagram'
  ) then
    raise exception 'Campanha Instagram não encontrada';
  end if;

  with eligible as (
    select c.id as contact_id, i.id as inbox_id,
           c.name, k.message, k.flyer_url
    from public.vila_campaigns k
    join public.vila_contacts c
      on c.channel='Instagram'
     and c.consent
     and c.consent_source<>''
    join lateral (
      select id
      from public.vila_inbox i
      where i.channel='Instagram'
        and i.kind='message'
        and i.external_id=c.address
        and i.received_at<=now()
        and i.received_at>now()-interval '24 hours'
      order by i.received_at desc
      limit 1
    ) i on true
    where k.id=p_campaign
      and (
        k.tag=''
        or exists (
          select 1
          from unnest(string_to_array(c.tags,',')) t
          where lower(trim(t))=lower(k.tag)
        )
      )
  ), ranked as (
    select eligible.*,
           row_number() over(order by contact_id)-1 as idx,
           count(*) over() as total
    from eligible
  )
  insert into public.vila_jobs(
    campaign_id,contact_id,inbox_id,message,flyer_url,due_at
  )
  select
    p_campaign,
    contact_id,
    inbox_id,
    replace(message,'{nome}',split_part(trim(name),' ',1)),
    flyer_url,
    greatest(
      now(),
      coalesce(
        (select scheduled_at from public.vila_campaigns where id=p_campaign),
        now()
      )
    ) + interval '48 hours' *
      (idx::double precision / greatest(total,1))
  from ranked
  on conflict(campaign_id,contact_id) do nothing;

  get diagnostics n = row_count;
  return n;
end;
$$;

grant execute on function public.vila_queue_instagram(uuid)
to authenticated;
