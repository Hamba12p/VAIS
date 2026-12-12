import { query, management } from './management.mjs';
const helpers = await query(`select p.oid::regprocedure::text as name, p.prorettype::regtype::text as result_type,
  pg_get_functiondef(p.oid) as definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='rls_auto_enable'`, { readOnly: true });
console.log(JSON.stringify(helpers.rows, null, 2));
const config = await management('/config/auth');
console.log(JSON.stringify(Object.fromEntries(Object.entries(config).filter(([key]) => /password.*(hibp|length)/.test(key))), null, 2));
