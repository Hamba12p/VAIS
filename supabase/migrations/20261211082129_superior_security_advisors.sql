-- The owner binding is administrative configuration, never a client record.
create policy deny_client_settings on superior_private.settings
for all to authenticated using (false) with check (false);

-- Supabase's DDL event-trigger helper must not be exposed as a callable RPC.
-- Revoking API-role EXECUTE does not change its event-trigger attachment.
do $$ begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='rls_auto_enable'
      and p.pronargs=0 and p.prorettype='event_trigger'::regtype
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
