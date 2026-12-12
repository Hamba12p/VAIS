alter table public.superior_finance add column invoice_id uuid references public.superior_finance(id) on delete set null;
create index superior_finance_invoice_idx on public.superior_finance(invoice_id);
create unique index superior_one_running_timer on public.superior_time_entries((true)) where ended_at is null;
create table public.superior_dependencies (
  id uuid primary key default gen_random_uuid(),project_id uuid not null references public.superior_projects(id) on delete cascade,
  depends_on uuid not null references public.superior_projects(id) on delete cascade,description text not null default '',created_at timestamptz not null default now(),
  unique(project_id,depends_on),check(project_id<>depends_on)
);
create index superior_dependencies_target_idx on public.superior_dependencies(depends_on);
create table public.superior_calendar_tokens (
  id uuid primary key default gen_random_uuid(),token_hash text not null unique check(length(token_hash)=64),expires_at timestamptz not null,
  revoked_at timestamptz,created_at timestamptz not null default now()
);
do $$ declare t text;begin
  foreach t in array array['superior_dependencies','superior_calendar_tokens'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated,service_role',t);
    execute format('create policy owner_access on public.%I for all to authenticated using((select superior_private.is_owner())) with check((select superior_private.is_owner()))',t);
    execute format('create trigger audit_mutation after insert or update or delete on public.%I for each row execute function superior_private.audit_mutation()',t);
  end loop;
end $$;
create function superior_private.validate_dependency() returns trigger
language plpgsql security invoker set search_path='' as $$ begin
  perform pg_advisory_xact_lock(731991);
  if exists(with recursive chain(id) as (select new.depends_on union select d.depends_on from public.superior_dependencies d join chain c on d.project_id=c.id where d.id<>new.id) select 1 from chain where id=new.project_id) then raise exception 'Dependency would create a cycle';end if;return new;
end $$;
revoke all on function superior_private.validate_dependency() from public,anon,authenticated;
create trigger validate_dependency before insert or update on public.superior_dependencies for each row execute function superior_private.validate_dependency();
create function superior_private.validate_payment() returns trigger
language plpgsql security invoker set search_path='' as $$ begin
  if new.invoice_id is not null and (new.kind<>'payment' or not exists(select 1 from public.superior_finance f where f.id=new.invoice_id and f.id<>new.id and f.kind in ('invoice','milestone') and f.project_id=new.project_id and f.currency=new.currency)) then raise exception 'Payment must match an invoice project and currency';end if;return new;
end $$;
revoke all on function superior_private.validate_payment() from public,anon,authenticated;
create trigger validate_payment before insert or update on public.superior_finance for each row execute function superior_private.validate_payment();
create trigger record_event after insert or update or delete on public.superior_finance for each row execute function superior_private.record_event();
create trigger record_event after insert or update or delete on public.superior_time_entries for each row execute function superior_private.record_event();
create trigger record_event after insert or update or delete on public.superior_dependencies for each row execute function superior_private.record_event();

create function superior_private.restore_workspace(p_backup jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t text;rows jsonb;columns text;updates text;count_rows integer;total integer:=0;
allowed constant text[]:=array['superior_clients','superior_projects','superior_items','superior_assets','superior_checks','superior_repos','superior_sessions','superior_handoffs','superior_messages','superior_reports','superior_time_entries','superior_finance','superior_events','superior_audit_log','superior_adoption_rules','superior_ci_links','superior_dependencies'];
begin
  if not superior_private.is_owner() then raise exception using errcode='42501',message='Owner required';end if;
  if p_backup->>'format' is distinct from 'superior-workspace' or p_backup->>'version' is distinct from '1' or jsonb_typeof(p_backup->'tables') is distinct from 'object' or octet_length(p_backup::text)>10485760 then raise exception 'Invalid workspace backup';end if;
  if exists(select 1 from jsonb_object_keys(p_backup->'tables') k where not(k=any(allowed))) then raise exception 'Unsupported backup table';end if;
  if exists(select 1 from unnest(allowed) as entry(table_name) where not (p_backup->'tables' ? entry.table_name)) then raise exception 'Backup is incomplete';end if;
  perform pg_advisory_xact_lock(731992);
  perform set_config('superior.actor','human',true);perform set_config('superior.provenance','hook_captured',true);
  foreach t in array allowed loop
    rows:=p_backup->'tables'->t;if jsonb_typeof(rows)<>'array' or jsonb_array_length(rows)>50000 then raise exception 'Invalid backup rows';end if;
    select string_agg(quote_ident(a.attname),',' order by a.attnum),string_agg(format('%I=excluded.%I',a.attname,a.attname),',' order by a.attnum) filter(where a.attname<>'id')
      into columns,updates from pg_attribute a where a.attrelid=('public.'||t)::regclass and a.attnum>0 and not a.attisdropped and a.attgenerated='';
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I,$1) %s on conflict(id) %s',t,columns,columns,t,case when t='superior_finance' then 'order by case when kind=''payment'' then 1 else 0 end' else '' end,case when t='superior_audit_log' then 'do nothing' else 'do update set '||updates end) using rows;
    get diagnostics count_rows=row_count;total:=total+count_rows;
  end loop;
  insert into public.superior_events(actor,provenance,kind,summary,data) values('human','hook_captured','workspace.restored','Workspace backup restored by owner',jsonb_build_object('rows',total));
  return jsonb_build_object('rows',total,'mode','merge_by_id');
end $$;
revoke all on function superior_private.restore_workspace(jsonb) from public,anon;
grant execute on function superior_private.restore_workspace(jsonb) to authenticated;
create function public.superior_restore_workspace(p_backup jsonb) returns jsonb language sql security invoker set search_path='' as $$select superior_private.restore_workspace(p_backup)$$;
revoke all on function public.superior_restore_workspace(jsonb) from public,anon;
grant execute on function public.superior_restore_workspace(jsonb) to authenticated;

create function superior_private.export_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare t text;rows jsonb;tables jsonb:='{}';result jsonb;begin
  if not superior_private.is_owner() then raise exception using errcode='42501',message='Owner required';end if;
  foreach t in array array['superior_clients','superior_projects','superior_items','superior_assets','superior_checks','superior_repos','superior_sessions','superior_handoffs','superior_messages','superior_reports','superior_time_entries','superior_finance','superior_events','superior_audit_log','superior_adoption_rules','superior_ci_links','superior_dependencies'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(r)-''search'' order by r.id),''[]''::jsonb) from public.%I r',t) into rows;
    if jsonb_array_length(rows)>50000 then raise exception 'Workspace exceeds portable backup row limit';end if;
    tables:=tables||jsonb_build_object(t,rows);
  end loop;
  result:=jsonb_build_object('format','superior-workspace','version',1,'exported_at',now(),'excluded','Authentication, agent credentials, bearer shares, calendar tokens and private operational caches','tables',tables);
  if octet_length(result::text)>10485760 then raise exception 'Workspace exceeds portable backup size limit';end if;return result;
end $$;
revoke all on function superior_private.export_workspace() from public,anon;
grant execute on function superior_private.export_workspace() to authenticated;
create function public.superior_export_workspace() returns jsonb language sql stable security invoker set search_path='' as $$select superior_private.export_workspace()$$;
revoke all on function public.superior_export_workspace() from public,anon;
grant execute on function public.superior_export_workspace() to authenticated;
create function public.superior_finance_totals(p_project uuid) returns table(currency text,billed numeric,received numeric,expenses numeric,outstanding numeric,"cashNet" numeric,margin numeric)
language sql stable security invoker set search_path='' as $$
  with totals as(select f.currency,coalesce(sum(amount) filter(where kind in ('invoice','milestone')),0) b,coalesce(sum(amount) filter(where kind='payment'),0) r,coalesce(sum(amount) filter(where kind='expense'),0) e from public.superior_finance f where project_id=p_project group by f.currency)
  select currency,b,r,e,b-r,r-e,case when b>0 then (b-e)/b*100 else null end from totals;
$$;
revoke all on function public.superior_finance_totals(uuid) from public,anon;
grant execute on function public.superior_finance_totals(uuid) to authenticated,service_role;
create function public.superior_time_total(p_project uuid) returns double precision language sql stable security invoker set search_path='' as $$select coalesce(sum(extract(epoch from(coalesce(ended_at,now())-started_at)))/3600,0)::double precision from public.superior_time_entries where project_id=p_project$$;
revoke all on function public.superior_time_total(uuid) from public,anon;
grant execute on function public.superior_time_total(uuid) to authenticated,service_role;
