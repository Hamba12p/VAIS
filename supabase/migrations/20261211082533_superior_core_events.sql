create function superior_private.record_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_data jsonb; project uuid; label text; event_actor text; begin
  if (auth.jwt()->>'role') = 'authenticated' and not superior_private.is_owner() then raise exception 'Owner access required'; end if;
  row_data := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  project := case when tg_table_name='superior_projects' then (row_data->>'id')::uuid else (row_data->>'project_id')::uuid end;
  if not exists(select 1 from public.superior_projects where id=project) then project:=null; end if;
  label := coalesce(row_data->>'name',row_data->>'title',tg_table_name);
  event_actor := coalesce(nullif(current_setting('superior.actor',true),''),case when auth.uid() is not null then 'human' else 'system' end);
  insert into public.superior_events(project_id,actor,provenance,kind,summary,data)
  values(project,event_actor,coalesce(nullif(current_setting('superior.provenance',true),''),'hook_captured'),
    tg_table_name||'.'||lower(tg_op),left(label,300)||' ('||lower(tg_op)||')',
    jsonb_build_object('entity',tg_table_name,'entity_id',row_data->>'id','operation',lower(tg_op),
      'status',row_data->>'status','verification_status',row_data->>'verification_status','due_on',row_data->>'due_on'));
  return coalesce(new,old);
end $$;
revoke all on function superior_private.record_event() from public, anon, authenticated;
create trigger record_event after insert or update or delete on public.superior_projects for each row execute function superior_private.record_event();
create trigger record_event after insert or update or delete on public.superior_items for each row execute function superior_private.record_event();
revoke insert,update,delete on public.superior_events from authenticated;
grant update(reviewed_at) on public.superior_events to authenticated;

create view public.superior_project_overview with (security_invoker=true) as
select p.id,p.name,p.description,p.status,p.due_on,p.budget,p.currency,p.created_at,p.updated_at,
  coalesce(i.item_count,0) as item_count,coalesce(i.total_weight,0) as total_weight,coalesce(i.verified_weight,0) as verified_weight
from public.superior_projects p left join lateral (
  select count(*) as item_count,sum(weight) as total_weight,
    sum(weight) filter(where verification_status='verified') as verified_weight
  from public.superior_items where project_id=p.id
) i on true;
revoke all on public.superior_project_overview from public, anon, authenticated;
grant select on public.superior_project_overview to authenticated,service_role;

create function public.superior_activity() returns table(day date,total bigint)
language sql stable security invoker set search_path='' as $$
  select (created_at at time zone 'Africa/Kampala')::date,count(*)
  from public.superior_events
  where created_at >= (now() at time zone 'Africa/Kampala')::date - interval '83 days'
  group by 1 order by 1;
$$;
revoke all on function public.superior_activity() from public,anon;
grant execute on function public.superior_activity() to authenticated,service_role;

create function superior_private.reject_secrets() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if to_jsonb(new)::text ~ '(-----BEGIN [A-Z ]*PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{16,}|github_pat_[A-Za-z0-9_]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|sk-(ant-|proj-)?[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,})' then
    raise exception 'Credential-like content rejected';
  end if;
  return new;
end $$;
revoke all on function superior_private.reject_secrets() from public,anon,authenticated;
do $$ declare t text; begin
  foreach t in array array['clients','projects','items','assets','checks','repos','sessions','events','handoffs','messages','reports','agent_tokens','time_entries','finance'] loop
    execute format('create trigger reject_secrets before insert or update on public.superior_%I for each row execute function superior_private.reject_secrets()',t);
  end loop;
end $$;
