-- Superior is isolated by prefix so existing public tables remain untouched.
create schema if not exists superior_private;
revoke all on schema superior_private from public, anon, authenticated;
grant usage on schema superior_private to authenticated;

create table superior_private.settings (
  singleton boolean primary key default true check (singleton),
  owner_uid uuid not null references auth.users(id)
);
alter table superior_private.settings enable row level security;
revoke all on superior_private.settings from public, anon, authenticated;

create function superior_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from superior_private.settings s where s.owner_uid = (select auth.uid())
  ) and (
    coalesce((select auth.jwt())->>'aal', '') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
  );
$$;
revoke all on function superior_private.is_owner() from public, anon;
grant execute on function superior_private.is_owner() to authenticated;

create table public.superior_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  email text, phone text, organisation text,
  created_at timestamptz not null default now()
);
create table public.superior_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','active','paused','completed','archived')),
  client_id uuid references public.superior_clients(id) on delete set null,
  due_on date, budget numeric(16,2) check (budget >= 0),
  currency text not null default 'UGX' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('english', name || ' ' || description)) stored
);
create index superior_projects_client_idx on public.superior_projects(client_id);
create index superior_projects_search_idx on public.superior_projects using gin(search);
create table public.superior_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  description text not null default '',
  kind text not null check (kind in ('task','milestone','bug','risk','decision','idea')),
  status text not null default 'backlog' check (status in ('backlog','active','blocked','done')),
  verification_status text not null default 'open' check (verification_status in ('open','claimed_done','verified')),
  weight numeric(8,2) not null default 1 check (weight > 0),
  due_on date, starts_on date, probability smallint check (probability between 1 and 5),
  impact smallint check (impact between 1 and 5),
  verified_at timestamptz, verification_evidence text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('english', title || ' ' || description)) stored,
  check (verification_status <> 'verified' or (verified_at is not null and length(verification_evidence) > 0))
);
create index superior_items_project_idx on public.superior_items(project_id, due_on);
create index superior_items_search_idx on public.superior_items using gin(search);
create table public.superior_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  name text not null, kind text not null check (kind in ('repo','domain','deploy','database','ssl','api','storage','service')),
  environment text not null default 'production', url text,
  renews_on date, monthly_cost numeric(16,2) not null default 0 check (monthly_cost >= 0),
  currency text not null default 'UGX', env_names text[] not null default '{}', runbook text not null default '',
  created_at timestamptz not null default now()
);
create index superior_assets_project_idx on public.superior_assets(project_id);
create table public.superior_checks (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.superior_assets(id) on delete cascade,
  ok boolean not null, status_code integer, latency_ms integer check (latency_ms >= 0),
  checked_at timestamptz not null default now(), detail text
);
create index superior_checks_asset_idx on public.superior_checks(asset_id, checked_at desc);
create table public.superior_repos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.superior_projects(id) on delete set null,
  fingerprint text not null unique, remote text, root_commit_sha text, local_path_hash text,
  status text not null default 'quarantined' check (status in ('quarantined','draft','adopted','ignored')),
  facts jsonb not null default '{}', created_at timestamptz not null default now()
);
create index superior_repos_project_idx on public.superior_repos(project_id);
create table public.superior_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  repo_id uuid references public.superior_repos(id) on delete set null,
  actor text not null check (actor in ('codex','copilot','human','system')),
  branch text, started_at timestamptz not null default now(), ended_at timestamptz,
  last_seen_at timestamptz not null default now(), summary text,
  status text not null default 'active' check (status in ('active','ended','recovered'))
);
create index superior_sessions_project_idx on public.superior_sessions(project_id, started_at desc);
create index superior_sessions_repo_idx on public.superior_sessions(repo_id);
create table public.superior_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.superior_projects(id) on delete set null,
  session_id uuid references public.superior_sessions(id) on delete set null,
  actor text not null check (actor in ('codex','copilot','human','system')),
  provenance text not null check (provenance in ('agent_reported','hook_captured','inferred')),
  kind text not null, summary text not null, data jsonb not null default '{}',
  idempotency_key text unique, reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index superior_events_project_idx on public.superior_events(project_id, created_at desc);
create index superior_events_session_idx on public.superior_events(session_id);
create table public.superior_handoffs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.superior_sessions(id) on delete cascade,
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  summary text not null, next_steps text not null, created_at timestamptz not null default now()
);
create index superior_handoffs_project_idx on public.superior_handoffs(project_id, created_at desc);
create index superior_handoffs_session_idx on public.superior_handoffs(session_id);
create table public.superior_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  client_id uuid references public.superior_clients(id) on delete set null,
  direction text not null check (direction in ('incoming','outgoing','draft')),
  subject text not null, body text not null, awaiting_reply boolean not null default false,
  follow_up_on date, created_at timestamptz not null default now()
);
create index superior_messages_project_idx on public.superior_messages(project_id);
create index superior_messages_client_idx on public.superior_messages(client_id);
create table public.superior_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.superior_projects(id) on delete set null,
  kind text not null, title text not null, body text not null,
  share_token_hash text unique, share_expires_at timestamptz,
  approved_at timestamptz, created_at timestamptz not null default now(),
  check ((share_token_hash is null) = (share_expires_at is null))
);
create index superior_reports_project_idx on public.superior_reports(project_id);
create table public.superior_agent_tokens (
  id uuid primary key default gen_random_uuid(), name text not null,
  token_hash text not null unique, actor text not null check (actor in ('codex','copilot')),
  scopes text[] not null, project_ids uuid[], revoked_at timestamptz,
  expires_at timestamptz not null, created_at timestamptz not null default now()
);
create table public.superior_time_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  description text not null, started_at timestamptz not null default now(), ended_at timestamptz,
  check (ended_at is null or ended_at >= started_at)
);
create index superior_time_entries_project_idx on public.superior_time_entries(project_id);
create table public.superior_finance (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.superior_projects(id) on delete cascade,
  kind text not null check (kind in ('invoice','payment','expense','milestone')),
  description text not null, amount numeric(16,2) not null check (amount >= 0),
  currency text not null default 'UGX' check (currency ~ '^[A-Z]{3}$'),
  due_on date, paid_at timestamptz, created_at timestamptz not null default now()
);
create index superior_finance_project_idx on public.superior_finance(project_id);
create table public.superior_audit_log (
  id uuid primary key default gen_random_uuid(), actor_uid uuid, action text not null,
  entity text not null, entity_id uuid, created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['clients','projects','items','assets','checks','repos','sessions','events','handoffs','messages','reports','agent_tokens','time_entries','finance','audit_log'] loop
    execute format('alter table public.superior_%I enable row level security', t);
    execute format('revoke all on public.superior_%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.superior_%I to authenticated', t);
    execute format('grant all on public.superior_%I to service_role', t);
    execute format('create policy owner_access on public.superior_%I for all to authenticated using ((select superior_private.is_owner())) with check ((select superior_private.is_owner()))', t);
  end loop;
end $$;

-- Owner actions are audited without copying potentially sensitive field values.
create function superior_private.audit_mutation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() = 'authenticated' and not superior_private.is_owner() then
    raise exception 'Owner access required';
  end if;
  insert into public.superior_audit_log(actor_uid,action,entity,entity_id)
  values (auth.uid(),TG_OP,TG_TABLE_NAME,coalesce(new.id,old.id));
  return coalesce(new,old);
end;
$$;
revoke all on function superior_private.audit_mutation() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['clients','projects','items','assets','checks','repos','sessions','events','handoffs','messages','reports','agent_tokens','time_entries','finance'] loop
    execute format('create trigger audit_mutation after insert or update or delete on public.superior_%I for each row execute function superior_private.audit_mutation()', t);
  end loop;
end $$;
revoke insert, update, delete on public.superior_audit_log from authenticated;
