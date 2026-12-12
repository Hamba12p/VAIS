import pg from 'pg';
import { required } from './env.mjs';
export function projectRef() {
  const match = /^([a-z0-9]+)\.supabase\.co$/.exec(new URL(required('NEXT_PUBLIC_SUPABASE_URL')).hostname);
  if (!match) throw new Error('Management API requires a hosted Supabase project URL.');
  return match[1];
}
export async function management(path, { method = 'GET', body } = {}) {
  if (!path.startsWith('/')) throw new Error('Invalid management path.');
  const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef()}${path}`, {
    method, headers: { Authorization: `Bearer ${required('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    const error = new Error(`Supabase management request failed with HTTP ${response.status}.`);
    error.code = `HTTP_${response.status}`;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}
export async function query(sql, { readOnly = false, parameters = [] } = {}) {
  if (!process.env.SUPABASE_DB_URL) {
    const data = await management('/database/query', { method: 'POST', body: { query: sql, parameters, read_only: readOnly } });
    return { rows: Array.isArray(data) ? data : data.result ?? [], rowCount: Array.isArray(data) ? data.length : data.result?.length ?? 0 };
  }
  const client = new pg.Client({ connectionString: required('SUPABASE_DB_URL'), connectionTimeoutMillis: 15000 });
  try { await client.connect(); const result = await client.query(sql, parameters.length ? parameters : undefined); return Array.isArray(result) ? result.at(-1) : result; }
  finally { await client.end(); }
}
export { sqlLiteral } from './sql.mjs';
