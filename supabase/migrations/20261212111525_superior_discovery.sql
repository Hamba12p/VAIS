alter table public.superior_sessions add column external_session_id text;
create index superior_sessions_external on public.superior_sessions(external_session_id);
alter table public.superior_sessions add column summary_provenance text check(summary_provenance in ('agent_reported','hook_captured','inferred'));
alter table public.superior_handoffs add column provenance text not null default 'inferred' check(provenance in ('agent_reported','hook_captured','inferred'));
update public.superior_handoffs h set provenance=coalesce((select e.provenance from public.superior_events e where e.data->>'entity_id'=h.id::text and e.kind='superior_handoffs.insert' order by e.created_at limit 1),'inferred');
create function superior_private.preserve_explicit_handoff() returns trigger
language plpgsql security invoker set search_path='' as $$
declare source text:=coalesce(nullif(current_setting('superior.provenance',true),''),'hook_captured');begin
  if tg_table_name='superior_sessions' then
    if new.summary is distinct from old.summary or new.ended_at is distinct from old.ended_at then
      if auth.uid() is null and old.summary_provenance='agent_reported' and source<>'agent_reported' then
        new.summary:=old.summary;new.ended_at:=old.ended_at;new.status:=old.status;new.summary_provenance:=old.summary_provenance;
      else new.summary_provenance:=source;end if;
    end if;
  else
    new.provenance:=source;
    if auth.uid() is null and source<>'agent_reported' and exists(select 1 from public.superior_handoffs where session_id=new.session_id and provenance='agent_reported') then return null;end if;
  end if;
  return new;
end $$;
revoke all on function superior_private.preserve_explicit_handoff() from public,anon,authenticated;
create trigger preserve_explicit_summary before update on public.superior_sessions for each row execute function superior_private.preserve_explicit_handoff();
create trigger preserve_explicit_handoff before insert on public.superior_handoffs for each row execute function superior_private.preserve_explicit_handoff();

create function public.superior_discover(p_token uuid,p_start jsonb,p_facts jsonb,p_assets jsonb,p_host text,p_key text,p_hash text,p_start_hash text,p_presence boolean default false) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare agent public.superior_agent_tokens%rowtype; repo public.superior_repos%rowtype;
  cached superior_private.agent_requests%rowtype; result jsonb; asset jsonb; project uuid; discovery_key text:='discovery:'||p_key;
begin
  select * into agent from public.superior_agent_tokens where id=p_token for share;
  if not found or agent.revoked_at is not null or agent.expires_at<=now() or agent.owner_uid is distinct from (select owner_uid from superior_private.settings) then raise exception using errcode='42501',message='Invalid token'; end if;
  if not('discover:write'=any(agent.scopes)) or (not p_presence and not('session:write'=any(agent.scopes))) then raise exception using errcode='42501',message='Discovery scope denied'; end if;
  if length(p_key)<8 or length(p_key)>128 or length(p_hash)<>64 or length(p_host)>256 then raise exception 'Invalid discovery request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(discovery_key,0));
  select * into cached from superior_private.agent_requests where operation_key=discovery_key;
  if found then
    if cached.owner_uid<>agent.owner_uid or cached.actor<>agent.actor or cached.request_hash<>p_hash then raise exception using errcode='40001',message='Discovery idempotency conflict'; end if;
    if agent.project_ids is not null and not(cached.project_id=any(agent.project_ids)) then raise exception using errcode='42501',message='Project scope denied'; end if;
    return cached.result;
  end if;
  if not p_presence then
    result:=public.superior_agent_call(p_token,'start_session',p_start,p_key,p_start_hash,'hook_captured');
    project:=(result->>'project_id')::uuid;
    select * into repo from public.superior_repos where id=(result->>'repo_id')::uuid;
    update public.superior_sessions set external_session_id=p_host where id=(result->>'session_id')::uuid and external_session_id is null;
  else
    perform set_config('superior.actor','system',true);perform set_config('superior.provenance','inferred',true);
    perform pg_advisory_xact_lock(hashtextextended(p_start->>'fingerprint',1));
    select * into repo from public.superior_repos where fingerprint=p_start->>'fingerprint' for update;
    if not found then
      if agent.project_ids is not null then raise exception using errcode='42501',message='Discovery requires all-project scope'; end if;
      insert into public.superior_projects(name,status) values(p_start->>'name','draft') returning id into project;
      insert into public.superior_repos(project_id,fingerprint,remote,root_commit_sha,local_path_hash,status)
      values(project,p_start->>'fingerprint',p_start->>'remote',p_start->>'root_commit_sha',p_start->>'local_path_hash','quarantined') returning * into repo;
    end if;
    project:=repo.project_id;
    if project is null or repo.status='ignored' or (agent.project_ids is not null and not(project=any(agent.project_ids))) then raise exception using errcode='42501',message='Repository access denied'; end if;
    result:=jsonb_build_object('project_id',project,'repo_id',repo.id,'session_id',null,'needs_profile',true,'collisions','[]'::jsonb);
  end if;
  update public.superior_repos set facts=facts||p_facts where id=repo.id and (facts||p_facts) is distinct from facts;
  perform set_config('superior.actor','system',true);perform set_config('superior.provenance','inferred',true);
  for asset in select * from jsonb_array_elements(p_assets) loop
    if not exists(select 1 from public.superior_assets where project_id=project and name=asset->>'name' and environment='unspecified') then
      insert into public.superior_assets(project_id,name,kind,environment,env_names,runbook)
      values(project,asset->>'name',asset->>'kind','unspecified',array(select jsonb_array_elements_text(coalesce(asset->'env_names','[]'::jsonb))),'Detected from repository metadata; deployment and cost are unverified.');
    end if;
  end loop;
  insert into superior_private.agent_requests(operation_key,owner_uid,actor,request_hash,project_id,result) values(discovery_key,agent.owner_uid,agent.actor,p_hash,project,result);
  return result;
end $$;
revoke all on function public.superior_discover(uuid,jsonb,jsonb,jsonb,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.superior_discover(uuid,jsonb,jsonb,jsonb,text,text,text,text,boolean) to service_role;
