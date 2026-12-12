alter table public.superior_agent_tokens add column owner_uid uuid references auth.users(id);
update public.superior_agent_tokens set owner_uid=(select owner_uid from superior_private.settings);
alter table public.superior_agent_tokens alter column owner_uid set not null;
grant select on superior_private.settings to service_role;
create index superior_agent_tokens_owner on public.superior_agent_tokens(owner_uid);

create table superior_private.agent_requests (
  operation_key text primary key, owner_uid uuid not null, actor text not null,
  request_hash text not null, project_id uuid, result jsonb not null,
  created_at timestamptz not null default now()
);
create table superior_private.agent_rates (
  token_id uuid not null references public.superior_agent_tokens(id) on delete cascade,
  bucket bigint not null, calls integer not null, primary key(token_id,bucket)
);
create index agent_rates_cleanup on superior_private.agent_rates(bucket);
alter table superior_private.agent_requests enable row level security;
alter table superior_private.agent_rates enable row level security;
create policy deny_client_requests on superior_private.agent_requests for all to authenticated using(false) with check(false);
create policy deny_client_rates on superior_private.agent_rates for all to authenticated using(false) with check(false);
revoke all on superior_private.agent_requests,superior_private.agent_rates from public,anon,authenticated;
grant select,insert,update,delete on superior_private.agent_requests,superior_private.agent_rates to service_role;

create function public.superior_agent_rate(p_token uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare count_now integer; minute bigint:=floor(extract(epoch from now())/60); begin
  delete from superior_private.agent_rates where bucket<minute-60;
  insert into superior_private.agent_rates(token_id,bucket,calls) values(p_token,minute,1)
  on conflict(token_id,bucket) do update set calls=superior_private.agent_rates.calls+1 returning calls into count_now;
  return count_now<=120;
end $$;
revoke all on function public.superior_agent_rate(uuid) from public,anon,authenticated;
grant execute on function public.superior_agent_rate(uuid) to service_role;

create function public.superior_agent_call(p_token uuid,p_operation text,p_args jsonb,p_key text,p_hash text,p_provenance text default 'agent_reported') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  agent public.superior_agent_tokens%rowtype; repo public.superior_repos%rowtype;
  active_session public.superior_sessions%rowtype; cached superior_private.agent_requests%rowtype;
  project uuid; record_id uuid; record_status text; result jsonb; required_scope text; collisions jsonb;
begin
  select * into agent from public.superior_agent_tokens where id=p_token for share;
  if not found or agent.revoked_at is not null or agent.expires_at<=now()
    or agent.owner_uid is distinct from (select owner_uid from superior_private.settings) then raise exception using errcode='42501',message='Invalid agent token'; end if;
  required_scope:=case p_operation
    when 'start_session' then 'session:write' when 'end_session' then 'session:write'
    when 'log' then 'log:write' when 'create_item' then 'items:write' when 'update_item' then 'items:write'
    when 'register_asset' then 'assets:write' when 'profile_project' then 'profile:write' when 'get_brief' then 'brief:read'
    else null end;
  if required_scope is null or not (required_scope=any(agent.scopes)) then raise exception using errcode='42501',message='Tool scope denied'; end if;
  if p_provenance not in ('agent_reported','hook_captured','inferred') then raise exception 'Invalid provenance'; end if;
  perform set_config('superior.actor',case when p_provenance='inferred' then 'system' else agent.actor end,true);
  perform set_config('superior.provenance',p_provenance,true);

  if p_operation='get_brief' then
    project:=(p_args->>'project_id')::uuid;
  elsif p_operation<>'start_session' then
    select * into active_session from public.superior_sessions where id=(p_args->>'session_id')::uuid for update;
    if not found or active_session.actor<>agent.actor then raise exception using errcode='42501',message='Session access denied'; end if;
    project:=active_session.project_id;
  end if;
  if project is not null and agent.project_ids is not null and not(project=any(agent.project_ids)) then raise exception using errcode='42501',message='Project scope denied'; end if;

  if p_operation<>'get_brief' then
    if length(p_key)<8 or length(p_key)>128 or length(p_hash)<>64 then raise exception 'Invalid idempotency key'; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_key,0));
    select * into cached from superior_private.agent_requests where operation_key=p_key;
    if found then
      if cached.request_hash<>p_hash or cached.actor<>agent.actor or cached.owner_uid<>agent.owner_uid then raise exception using errcode='40001',message='Idempotency conflict'; end if;
      if agent.project_ids is not null and (cached.project_id is null or not(cached.project_id=any(agent.project_ids))) then raise exception using errcode='42501',message='Cached project scope denied'; end if;
      return cached.result;
    end if;
  end if;

  case p_operation
  when 'start_session' then
    perform pg_advisory_xact_lock(hashtextextended(p_args->>'fingerprint',1));
    select * into repo from public.superior_repos where fingerprint=p_args->>'fingerprint' for update;
    if not found and p_args->>'root_commit_sha' is not null then
      select * into repo from public.superior_repos where local_path_hash=p_args->>'local_path_hash' and root_commit_sha is null and status in ('draft','quarantined') limit 1 for update;
      if found then update public.superior_repos set fingerprint=p_args->>'fingerprint',root_commit_sha=p_args->>'root_commit_sha',remote=p_args->>'remote' where id=repo.id returning * into repo; end if;
    end if;
    if repo.id is null then
      if agent.project_ids is not null or not('discover:write'=any(agent.scopes)) then raise exception using errcode='42501',message='Discovery scope denied'; end if;
      insert into public.superior_projects(name,status) values(left(p_args->>'name',200),'draft') returning id into project;
      insert into public.superior_repos(project_id,fingerprint,remote,root_commit_sha,local_path_hash,status)
      values(project,p_args->>'fingerprint',p_args->>'remote',p_args->>'root_commit_sha',p_args->>'local_path_hash','draft') returning * into repo;
    end if;
    if repo.status='ignored' or repo.project_id is null then raise exception using errcode='42501',message='Repository is ignored or unassigned'; end if;
    project:=repo.project_id;
    if agent.project_ids is not null and not(project=any(agent.project_ids)) then raise exception using errcode='42501',message='Project scope denied'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('session_id',s.id,'actor',s.actor,'branch',s.branch,'last_seen_at',s.last_seen_at)),'[]'::jsonb) into collisions
      from public.superior_sessions s where s.project_id=project and s.status='active' and s.last_seen_at>now()-interval '30 minutes';
    insert into public.superior_sessions(project_id,repo_id,actor,branch) values(project,repo.id,agent.actor,p_args->>'branch') returning id into record_id;
    result:=jsonb_build_object('project_id',project,'session_id',record_id,'repo_id',repo.id,'needs_profile',repo.facts->'profiled' is distinct from 'true'::jsonb,'collisions',collisions);
  when 'log' then
    insert into public.superior_events(project_id,session_id,actor,provenance,kind,summary,data,idempotency_key)
    values(project,active_session.id,case when p_provenance='inferred' then 'system' else agent.actor end,p_provenance,p_args->>'kind',p_args->>'summary',coalesce(p_args->'data','{}'::jsonb),p_key) returning id into record_id;
    result:=jsonb_build_object('event_id',record_id,'project_id',project);
  when 'create_item' then
    insert into public.superior_items(project_id,title,description,kind,status,verification_status,weight,due_on,starts_on,probability,impact)
    values(project,p_args->>'title',coalesce(p_args->>'description',''),p_args->>'kind',coalesce(p_args->>'status','backlog'),
      case when p_args->>'status'='done' then 'claimed_done' else 'open' end,coalesce((p_args->>'weight')::numeric,1),
      (p_args->>'due_on')::date,(p_args->>'starts_on')::date,(p_args->>'probability')::smallint,(p_args->>'impact')::smallint) returning id into record_id;
    result:=jsonb_build_object('item_id',record_id,'project_id',project);
  when 'update_item' then
    update public.superior_items set title=coalesce(p_args->>'title',title),description=coalesce(p_args->>'description',description),
      status=coalesce(p_args->>'status',status),verification_status=case when coalesce(p_args->>'status',status)='done' then 'claimed_done' else 'open' end,
      weight=coalesce((p_args->>'weight')::numeric,weight),due_on=case when p_args?'due_on' then (p_args->>'due_on')::date else due_on end,
      probability=coalesce((p_args->>'probability')::smallint,probability),impact=coalesce((p_args->>'impact')::smallint,impact),
      verified_at=null,verification_evidence=null,updated_at=now()
    where id=(p_args->>'item_id')::uuid and project_id=project and updated_at=(p_args->>'expected_updated_at')::timestamptz returning id,verification_status into record_id,record_status;
    if record_id is null then raise exception using errcode='40001',message='Item changed or is outside this session'; end if;
    result:=jsonb_build_object('item_id',record_id,'project_id',project,'verification_status',record_status);
  when 'register_asset' then
    insert into public.superior_assets(project_id,name,kind,environment,url,env_names,runbook,monthly_cost,currency,check_enabled)
    values(project,p_args->>'name',p_args->>'kind',coalesce(p_args->>'environment','production'),p_args->>'url',
      array(select jsonb_array_elements_text(coalesce(p_args->'env_names','[]'::jsonb))),coalesce(p_args->>'runbook',''),
      coalesce((p_args->>'monthly_cost')::numeric,0),coalesce(p_args->>'currency','UGX'),false) returning id into record_id;
    result:=jsonb_build_object('asset_id',record_id,'project_id',project);
  when 'profile_project' then
    update public.superior_projects set name=coalesce(p_args->>'name',name),description=p_args->>'description',updated_at=now() where id=project and status='draft' returning id into record_id;
    if record_id is null then
      insert into public.superior_events(project_id,session_id,actor,provenance,kind,summary,data,idempotency_key)
      values(project,active_session.id,agent.actor,p_provenance,'profile.proposed','Agent profile awaiting owner review',p_args-'idempotency_key',p_key);
    else
      update public.superior_repos set facts=facts||'{"profiled":true}'::jsonb where project_id=project;
    end if;
    result:=jsonb_build_object('project_id',project,'applied_to_draft',record_id is not null);
  when 'end_session' then
    update public.superior_sessions set status=case when p_provenance='inferred' then 'recovered' else 'ended' end,ended_at=now(),last_seen_at=now(),summary=p_args->>'summary' where id=active_session.id;
    insert into public.superior_handoffs(session_id,project_id,summary,next_steps) values(active_session.id,project,p_args->>'summary',p_args->>'next_steps') returning id into record_id;
    result:=jsonb_build_object('session_id',active_session.id,'handoff_id',record_id,'project_id',project);
  when 'get_brief' then
    select jsonb_build_object(
      'project',jsonb_build_object('id',p.id,'name',p.name,'description',left(p.description,4000),'status',p.status,'due_on',p.due_on),
      'open_items',coalesce((select jsonb_agg(to_jsonb(i)) from (select id,title,left(description,1000) as description,kind,status,verification_status,updated_at,due_on from public.superior_items where project_id=p.id and verification_status<>'verified' order by created_at desc limit 50) i),'[]'::jsonb),
      'decisions',coalesce((select jsonb_agg(to_jsonb(i)) from (select id,title,left(description,1000) as description,verification_status from public.superior_items where project_id=p.id and kind='decision' order by created_at desc limit 20) i),'[]'::jsonb),
      'risks',coalesce((select jsonb_agg(to_jsonb(i)) from (select id,title,probability,impact,verification_status from public.superior_items where project_id=p.id and kind='risk' and verification_status<>'verified' order by created_at desc limit 20) i),'[]'::jsonb),
      'assets',coalesce((select jsonb_agg(to_jsonb(a)) from (select id,name,kind,environment,url,env_names,left(runbook,1000) as runbook from public.superior_assets where project_id=p.id order by created_at desc limit 30) a),'[]'::jsonb),
      'last_handoff',(select jsonb_build_object('summary',left(h.summary,4000),'next_steps',left(h.next_steps,4000),'created_at',h.created_at) from public.superior_handoffs h where h.project_id=p.id order by h.created_at desc limit 1)
    ) into result from public.superior_projects p where p.id=project;
    if result is null then raise exception using errcode='42501',message='Project unavailable'; end if;
  end case;

  if p_operation not in ('start_session','get_brief','end_session') then update public.superior_sessions set last_seen_at=now() where id=active_session.id; end if;
  if p_operation<>'get_brief' then insert into superior_private.agent_requests(operation_key,owner_uid,actor,request_hash,project_id,result) values(p_key,agent.owner_uid,agent.actor,p_hash,project,result); end if;
  return result;
end $$;
revoke all on function public.superior_agent_call(uuid,text,jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.superior_agent_call(uuid,text,jsonb,text,text,text) to service_role;

create trigger record_event after insert or update or delete on public.superior_sessions for each row execute function superior_private.record_event();
create trigger record_event after insert or update or delete on public.superior_repos for each row execute function superior_private.record_event();
create trigger record_event after insert or update or delete on public.superior_handoffs for each row execute function superior_private.record_event();
create trigger record_event after insert or update or delete on public.superior_agent_tokens for each row execute function superior_private.record_event();
