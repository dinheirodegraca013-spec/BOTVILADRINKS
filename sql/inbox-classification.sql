begin;
alter table public.vila_inbox add column if not exists topic text not null default 'outros';
alter table public.vila_inbox add column if not exists automation_status text not null default 'received'
  check (automation_status in ('received','answered','human_review','failed'));
commit;
