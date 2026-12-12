alter table public.superior_items add column scope_status text check(scope_status in ('proposed','approved','rejected'));
alter table public.superior_items add column scope_cost numeric(16,2) check(scope_cost>=0);
alter table public.superior_items add column scope_currency text check(scope_currency ~ '^[A-Z]{3}$');
alter table public.superior_items add column scope_days integer check(scope_days>=0);
alter table public.superior_items add constraint scope_is_idea check(scope_status is null or kind='idea');
alter table public.superior_reports add column generation_key text unique;
create table public.superior_report_shares (
  id uuid primary key default gen_random_uuid(),report_id uuid not null references public.superior_reports(id) on delete cascade,
  token_hash text not null unique check(length(token_hash)=64),title text not null,body text not null,kind text not null,
  expires_at timestamptz not null,revoked_at timestamptz,created_at timestamptz not null default now()
);
alter table public.superior_report_shares enable row level security;
revoke all on public.superior_report_shares from public,anon,authenticated;
grant select,insert,delete on public.superior_report_shares to authenticated;
grant update(revoked_at) on public.superior_report_shares to authenticated;
grant all on public.superior_report_shares to service_role;
create policy owner_access on public.superior_report_shares for all to authenticated using((select superior_private.is_owner())) with check((select superior_private.is_owner()));
create index superior_report_shares_report_idx on public.superior_report_shares(report_id);
create function superior_private.report_share_snapshot() returns trigger
language plpgsql security invoker set search_path='' as $$
declare report public.superior_reports%rowtype;begin
  if tg_op='UPDATE' then
    if (to_jsonb(new)-'revoked_at') is distinct from (to_jsonb(old)-'revoked_at') then raise exception 'Share snapshots are immutable';end if;
    if old.revoked_at is not null and new.revoked_at is null then raise exception 'Revoked shares cannot be reactivated';end if;
  else
    select * into report from public.superior_reports where id=new.report_id for share;
    if not found or report.approved_at is null then raise exception 'Approve the report before sharing';end if;
    if new.expires_at<=now() or new.expires_at>now()+interval '30 days' then raise exception 'Expiry must be within 30 days';end if;
    new.title:=report.title;new.body:=report.body;new.kind:=report.kind;
  end if;
  return new;
end $$;
revoke all on function superior_private.report_share_snapshot() from public,anon,authenticated;
create trigger report_share_snapshot before insert or update on public.superior_report_shares for each row execute function superior_private.report_share_snapshot();
create function superior_private.invalidate_report_approval() returns trigger
language plpgsql security invoker set search_path='' as $$ begin
  if new.title is distinct from old.title or new.body is distinct from old.body or new.kind is distinct from old.kind then new.approved_at:=null;end if;return new;
end $$;
revoke all on function superior_private.invalidate_report_approval() from public,anon,authenticated;
create trigger invalidate_report_approval before update on public.superior_reports for each row execute function superior_private.invalidate_report_approval();
do $$ declare t text;begin
  foreach t in array array['clients','messages','reports'] loop
    execute format('create trigger record_event after insert or update or delete on public.superior_%I for each row execute function superior_private.record_event()',t);
  end loop;
end $$;
create trigger audit_mutation after insert or update or delete on public.superior_report_shares for each row execute function superior_private.audit_mutation();
