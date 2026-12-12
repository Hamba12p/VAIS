create table superior_private.webhook_receipts (
  delivery uuid primary key, request_hash text not null, received_at timestamptz not null default now()
);
alter table superior_private.webhook_receipts enable row level security;
revoke all on superior_private.webhook_receipts from public,anon,authenticated;
grant all on superior_private.webhook_receipts to service_role;
create policy deny_api on superior_private.webhook_receipts for all to authenticated using(false) with check(false);
create index superior_repos_remote_idx on public.superior_repos(remote);

create function public.superior_github_event(p_delivery uuid,p_hash text,p_remote text,p_kind text,p_summary text,p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare old_hash text; projects uuid[]; event_id uuid;
begin
  if length(p_hash)<>64 or p_kind not in ('github.push','github.pull_request','github.workflow_run','github.check_run') or length(p_summary)>1000 or pg_column_size(p_data)>20000 then raise exception 'Invalid webhook event';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_delivery::text,2));
  select request_hash into old_hash from superior_private.webhook_receipts where delivery=p_delivery;
  if found then
    if old_hash<>p_hash then raise exception using errcode='40001',message='Delivery identity conflict';end if;
    return jsonb_build_object('duplicate',true);
  end if;
  select array_agg(distinct project_id) into projects from public.superior_repos where remote=p_remote and project_id is not null and status<>'ignored';
  if coalesce(cardinality(projects),0)<>1 then return jsonb_build_object('recorded',false,'reason','Repository must resolve to one project');end if;
  perform set_config('superior.actor','system',true);perform set_config('superior.provenance','hook_captured',true);
  insert into superior_private.webhook_receipts(delivery,request_hash) values(p_delivery,p_hash);
  insert into public.superior_events(project_id,actor,provenance,kind,summary,data,idempotency_key)
  values(projects[1],'system','hook_captured',p_kind,p_summary,p_data,'github:'||p_delivery::text) returning id into event_id;
  return jsonb_build_object('recorded',true,'event_id',event_id);
end $$;
revoke all on function public.superior_github_event(uuid,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.superior_github_event(uuid,text,text,text,text,jsonb) to service_role;

create function public.superior_reconcile() returns integer
language plpgsql security invoker set search_path='' as $$
declare recorded integer;
begin
  perform set_config('superior.actor','system',true);perform set_config('superior.provenance','inferred',true);
  insert into public.superior_events(project_id,actor,provenance,kind,summary,data,idempotency_key)
  select r.project_id,'system','inferred','reconcile.git','Repository metadata contains a Git revision without a matching recorded work event.',
    jsonb_build_object('repo_id',r.id,'head',r.facts#>>'{git,head}','observed_at',r.facts->>'observed_at','verification','Not verified'),
    'reconcile:'||r.id::text||':'||(r.facts#>>'{git,head}')
  from public.superior_repos r where r.project_id is not null and r.status<>'ignored' and r.facts#>>'{git,head}' ~ '^[a-f0-9]{40,64}$'
  and not exists(select 1 from public.superior_events e where e.project_id=r.project_id and (e.data#>>'{git,head}'=r.facts#>>'{git,head}' or e.data->>'head'=r.facts#>>'{git,head}'))
  on conflict(idempotency_key) do nothing;
  get diagnostics recorded=row_count;
  return recorded;
end $$;
revoke all on function public.superior_reconcile() from public,anon,authenticated;
grant execute on function public.superior_reconcile() to service_role;
create view public.superior_session_debt with(security_invoker=true) as
select s.id,s.project_id,s.actor,s.branch,s.status,s.last_seen_at,
case when s.status='active' then 'No recent heartbeat' else 'No handoff recorded' end as reason
from public.superior_sessions s where (s.status='active' and s.last_seen_at<now()-interval '30 minutes')
or (s.status<>'active' and not exists(select 1 from public.superior_handoffs h where h.session_id=s.id));
grant select on public.superior_session_debt to authenticated,service_role;
