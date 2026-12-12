create table public.superior_adoption_rules (
  id uuid primary key default gen_random_uuid(), github_owner text not null unique check(github_owner ~ '^[a-z0-9][a-z0-9-]{0,38}$'), created_at timestamptz not null default now()
);
create table public.superior_ci_links (
  id uuid primary key default gen_random_uuid(), item_id uuid not null unique references public.superior_items(id) on delete cascade,
  repo_id uuid not null references public.superior_repos(id) on delete cascade,
  head_sha text not null check(head_sha ~ '^[a-f0-9]{40,64}$'),check_name text not null check(length(check_name) between 1 and 300),
  item_updated_at timestamptz not null,created_at timestamptz not null default now()
);
create index superior_ci_links_repo_idx on public.superior_ci_links(repo_id,head_sha);
do $$ declare t text;begin
  foreach t in array array['superior_adoption_rules','superior_ci_links'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated,service_role',t);
    execute format('create policy owner_access on public.%I for all to authenticated using((select superior_private.is_owner())) with check((select superior_private.is_owner()))',t);
    execute format('create trigger audit_mutation after insert or update or delete on public.%I for each row execute function superior_private.audit_mutation()',t);
  end loop;
end $$;
create function superior_private.auto_adopt_repo() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('quarantined','draft') and new.remote ~ '^github.com/[^/]+/[^/]+$'
  and exists(select 1 from public.superior_adoption_rules where github_owner=split_part(new.remote,'/',2)) then
    new.status:='adopted';
    update public.superior_projects set status='active',updated_at=now() where id=new.project_id and status='draft';
    insert into public.superior_events(project_id,actor,provenance,kind,summary,data)
    values(new.project_id,'system','inferred','repo.auto_adopted','Repository adopted by an owner-configured remote-name rule.',jsonb_build_object('remote',new.remote));
  end if;
  return new;
end $$;
revoke all on function superior_private.auto_adopt_repo() from public,anon,authenticated;
create trigger auto_adopt_repo before insert on public.superior_repos for each row execute function superior_private.auto_adopt_repo();

create function superior_private.review_repo(p_repo uuid,p_action text,p_target uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare repo public.superior_repos%rowtype;t text;begin
  if not superior_private.is_owner() then raise exception using errcode='42501',message='Owner required';end if;
  select * into repo from public.superior_repos where id=p_repo for update;
  if not found then raise exception 'Repository missing';end if;
  perform set_config('superior.actor','human',true);perform set_config('superior.provenance','hook_captured',true);
  if p_action='adopt' then
    update public.superior_repos set status='adopted' where id=p_repo;
    update public.superior_projects set status='active',updated_at=now() where id=repo.project_id and status='draft';
  elsif p_action='ignore' then
    update public.superior_repos set status='ignored' where id=p_repo;
  elsif p_action='merge' then
    if repo.project_id=p_target then return p_target;end if;
    perform 1 from public.superior_projects where id in (repo.project_id,p_target) order by id for update;
    if p_target is null or not exists(select 1 from public.superior_projects where id=p_target) or not exists(select 1 from public.superior_projects where id=repo.project_id and status='draft')
    or (select count(*) from public.superior_repos where project_id=repo.project_id)<>1 then raise exception 'Merge requires a single-repository draft and an existing target';end if;
    foreach t in array array['items','assets','sessions','handoffs','messages','reports','time_entries','finance','events','repos'] loop
      execute format('update public.superior_%I set project_id=$1 where project_id=$2',t) using p_target,repo.project_id;
    end loop;
    update public.superior_repos set status='adopted' where id=p_repo;
    update public.superior_projects set status='archived',updated_at=now() where id=repo.project_id;
    insert into public.superior_events(project_id,actor,provenance,kind,summary,data) values(p_target,'human','hook_captured','project.merged','Draft project merged by owner',jsonb_build_object('source_project',repo.project_id));
    return p_target;
  else raise exception 'Invalid review action';end if;
  return repo.project_id;
end $$;
revoke all on function superior_private.review_repo(uuid,text,uuid) from public,anon;
grant execute on function superior_private.review_repo(uuid,text,uuid) to authenticated;
create function public.superior_review_repo(p_repo uuid,p_action text,p_target uuid default null) returns uuid
language sql security invoker set search_path='' as $$ select superior_private.review_repo(p_repo,p_action,p_target) $$;
revoke all on function public.superior_review_repo(uuid,text,uuid) from public,anon;
grant execute on function public.superior_review_repo(uuid,text,uuid) to authenticated;

create function superior_private.verify_ci_claims() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.actor='system' and new.provenance='hook_captured' and new.kind in ('github.workflow_run','github.check_run')
    and new.data->>'status'='completed' and new.data->>'conclusion'='success'
    and exists(select 1 from superior_private.webhook_receipts where 'github:'||delivery::text=new.idempotency_key) then
    update public.superior_items i set status='done',verification_status='verified',verified_at=now(),updated_at=now(),verification_evidence='Signed GitHub CI: '||left(new.data->>'name',300)||' at '||(new.data->>'head')
    from public.superior_ci_links l join public.superior_repos r on r.id=l.repo_id
    where i.id=l.item_id and i.project_id=new.project_id and r.project_id=i.project_id and r.remote=new.data->>'remote'
    and l.head_sha=new.data->>'head' and l.check_name=new.data->>'name' and l.item_updated_at=i.updated_at and i.verification_status='claimed_done';
  end if;
  return new;
end $$;
revoke all on function superior_private.verify_ci_claims() from public,anon,authenticated;
create trigger verify_ci_claims after insert on public.superior_events for each row execute function superior_private.verify_ci_claims();
