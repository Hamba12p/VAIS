alter table public.superior_assets add column check_enabled boolean not null default false;
alter table public.superior_assets add column expected_status integer not null default 200 check (expected_status between 100 and 599);
alter table public.superior_assets add column last_checked_at timestamptz;
create index superior_assets_check_queue on public.superior_assets(last_checked_at nulls first) where check_enabled;
alter table public.superior_checks add column check_slot timestamptz not null default date_trunc('hour',now());
create unique index superior_checks_slot_unique on public.superior_checks(asset_id,check_slot);
create trigger record_event after insert or update or delete on public.superior_assets for each row execute function superior_private.record_event();

create or replace view public.superior_project_overview with (security_invoker=true) as
select p.id,p.name,p.description,p.status,p.due_on,p.budget,p.currency,p.created_at,p.updated_at,
  coalesce(i.item_count,0) as item_count,coalesce(i.total_weight,0) as total_weight,coalesce(i.verified_weight,0) as verified_weight
from public.superior_projects p left join lateral (
  select count(*) as item_count,
    sum(weight) filter(where kind in ('task','milestone','bug')) as total_weight,
    sum(weight) filter(where verification_status='verified' and kind in ('task','milestone','bug')) as verified_weight
  from public.superior_items where project_id=p.id
) i on true;

create function public.superior_health_data(p_project uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
  'project',jsonb_build_object('due_on',p.due_on,'budget',p.budget,'currency',p.currency,'created_at',p.created_at),
  'items',coalesce((select jsonb_agg(jsonb_build_object('kind',i.kind,'status',i.status,'verification_status',i.verification_status,'weight',i.weight,'due_on',i.due_on,'created_at',i.created_at,'verified_at',i.verified_at,'probability',i.probability,'impact',i.impact)) from public.superior_items i where i.project_id=p.id),'[]'::jsonb),
  'expenses',coalesce((select sum(f.amount) from public.superior_finance f where f.project_id=p.id and f.kind='expense' and f.currency=p.currency),0),
  'other_currency_expenses',coalesce((select count(*) from public.superior_finance f where f.project_id=p.id and f.kind='expense' and f.currency<>p.currency),0),
  'awaiting_since',(select min(m.created_at) from public.superior_messages m where m.project_id=p.id and m.direction='outgoing' and m.awaiting_reply),
  'last_event',(select max(e.created_at) from public.superior_events e where e.project_id=p.id and e.actor<>'system')
) from public.superior_projects p where p.id=p_project;
$$;
revoke all on function public.superior_health_data(uuid) from public,anon;
grant execute on function public.superior_health_data(uuid) to authenticated,service_role;

create function public.superior_health_batch(p_projects uuid[]) returns table(id uuid,data jsonb)
language sql stable security invoker set search_path='' as $$
  select p.id,public.superior_health_data(p.id) from public.superior_projects p where p.id=any(p_projects) limit 100;
$$;
revoke all on function public.superior_health_batch(uuid[]) from public,anon;
grant execute on function public.superior_health_batch(uuid[]) to authenticated,service_role;

create view public.superior_latest_checks with (security_invoker=true) as
select distinct on (asset_id) id,asset_id,ok,status_code,latency_ms,checked_at,detail,check_slot
from public.superior_checks order by asset_id,checked_at desc,id;
revoke all on public.superior_latest_checks from public,anon,authenticated;
grant select on public.superior_latest_checks to authenticated,service_role;

create function public.superior_asset_costs(p_project uuid) returns table(currency text,total numeric)
language sql stable security invoker set search_path='' as $$
  select a.currency,sum(a.monthly_cost) from public.superior_assets a where a.project_id=p_project group by a.currency;
$$;
revoke all on function public.superior_asset_costs(uuid) from public,anon;
grant execute on function public.superior_asset_costs(uuid) to authenticated,service_role;

create table superior_private.job_leases(name text primary key,token uuid not null,expires_at timestamptz not null);
alter table superior_private.job_leases enable row level security;
create policy deny_client_leases on superior_private.job_leases for all to authenticated using(false) with check(false);
revoke all on superior_private.job_leases from public,anon,authenticated;
grant usage on schema superior_private to service_role;
grant select,insert,update,delete on superior_private.job_leases to service_role;
create function public.superior_claim_job(p_name text,p_seconds integer) returns uuid
language plpgsql security invoker set search_path='' as $$
declare lease uuid; begin
  if length(p_name)>100 or p_seconds<1 or p_seconds>86400 then raise exception 'Invalid lease'; end if;
  delete from superior_private.job_leases where expires_at<now()-interval '7 days';
  insert into superior_private.job_leases(name,token,expires_at) values(p_name,gen_random_uuid(),now()+make_interval(secs=>p_seconds))
  on conflict(name) do update set token=excluded.token,expires_at=excluded.expires_at
  where superior_private.job_leases.expires_at<now() returning token into lease;
  return lease;
end $$;
create function public.superior_finish_job(p_name text,p_token uuid,p_success boolean) returns void
language sql security invoker set search_path='' as $$
  update superior_private.job_leases set expires_at=case when p_success then now()+interval '24 hours' else '-infinity'::timestamptz end
  where name=p_name and token=p_token;
$$;
revoke all on function public.superior_claim_job(text,integer),public.superior_finish_job(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.superior_claim_job(text,integer),public.superior_finish_job(text,uuid,boolean) to service_role;
