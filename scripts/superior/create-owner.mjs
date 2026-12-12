import { createClient } from './client.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { required } from './env.mjs';

const email = required('SUPERIOR_SETUP_EMAIL').trim();
const password = required('SUPERIOR_SETUP_PASSWORD');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Enter a valid owner email address.');
if (password.length < 12 || password.length > 1024) throw new Error('Use a password between 12 and 1024 characters.');
const client = createClient(required('NEXT_PUBLIC_SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
const existing = await client.auth.admin.listUsers({ page: 1, perPage: 1 });
if (existing.error) throw new Error('Unable to inspect the Auth user list. Check the service role key.');
if (existing.data.users.length) throw new Error('Auth users already exist. Set OWNER_UID to the intended user; this script does not choose or replace an existing owner.');
if (process.env.OWNER_UID) throw new Error('OWNER_UID is already configured. Refusing to create another owner.');
const { data, error } = await client.auth.admin.createUser({ email, password, email_confirm: true });
delete process.env.SUPERIOR_SETUP_PASSWORD;
if (error || !data.user) throw new Error('Owner creation failed. Check Supabase Auth administration.');
const file = '.env.local';
const current = await readFile(file, 'utf8');
if (/^OWNER_UID=.+/m.test(current)) throw new Error(`The environment changed during setup. Owner created with UUID ${data.user.id}; reconcile OWNER_UID before proceeding.`);
const updated = /^OWNER_UID=/m.test(current)
  ? current.replace(/^OWNER_UID=.*$/m, `OWNER_UID=${data.user.id}`)
  : `${current.trimEnd()}\nOWNER_UID=${data.user.id}\n`;
await writeFile(file, updated, 'utf8');
console.log(`Owner created; OWNER_UID configured (${data.user.id}). Password was not saved to disk. Run the migration and owner seed next.`);
