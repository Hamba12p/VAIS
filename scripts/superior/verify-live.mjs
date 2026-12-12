import { createClient } from './client.mjs';
import { required, ownerUid } from './env.mjs';
import { query } from './management.mjs';

const url = required('NEXT_PUBLIC_SUPABASE_URL');
const key = required('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
const publicClient = createClient(url, key, { auth: { persistSession: false } });
const { error } = await publicClient.from('superior_projects').select('id').limit(1);
if (!error || !['42501','PGRST301'].includes(error.code)) {
  console.error('Anonymous denial not established. Result code:', error?.code ?? 'allowed');
  process.exitCode = 1;
} else console.log('PASS: live anonymous project access denied.');
const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(15000) });
if (!settings.ok) throw new Error('Unable to verify hosted Auth settings.');
const auth = await settings.json();
if (auth.disable_signup !== true) { console.error('FAIL: hosted public signups are not disabled.'); process.exitCode = 1; }
else console.log('PASS: hosted public signups disabled.');
if ((!process.env.SUPABASE_DB_URL && !process.env.SUPABASE_ACCESS_TOKEN) || !process.env.OWNER_UID) {
  console.error('BLOCKED: configure database access and OWNER_UID for hosted verification.');
  process.exit(1);
}
try {
  const { rows } = await query('select owner_uid from superior_private.settings', { readOnly: true });
  if (rows.length !== 1 || rows[0].owner_uid !== ownerUid()) throw new Error('Database owner does not match OWNER_UID.');
  const policies = await query("select tablename, rowsecurity from pg_tables where schemaname='public' and tablename like 'superior_%'", { readOnly: true });
  if (policies.rowCount < 15 || policies.rows.some(t => !t.rowsecurity)) throw new Error('Missing tables or RLS.');
  console.log('PASS: hosted owner binding and RLS flags verified.');
} catch (error) {
  console.error('Hosted database verification failed:', error.code ?? 'configuration or schema mismatch');
  process.exitCode = 1;
}
