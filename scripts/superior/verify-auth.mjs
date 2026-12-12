import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from './client.mjs';
import { required, ownerUid } from './env.mjs';

const url = required('NEXT_PUBLIC_SUPABASE_URL');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, required('SUPABASE_SERVICE_ROLE_KEY'), options);
const makeClient = () => createClient(url, required('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), options);
const owner = makeClient();
const outsider = makeClient();
const ownerId = ownerUid();
let testUserId;
let projectId;
const check = (result, label) => { if (result.error) throw new Error(`${label} failed (${result.error.code ?? result.error.status ?? 'unknown'}).`); return result.data; };

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.toUpperCase().replace(/=+$/, '')].map(c => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const bytes = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const time = Buffer.alloc(8); time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', bytes).update(time).digest();
  const offset = digest.at(-1) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

try {
  const profile = check(await admin.auth.admin.getUserById(ownerId), 'Owner lookup');
  const link = check(await admin.auth.admin.generateLink({ type: 'magiclink', email: profile.user.email }), 'Service-assisted test session');
  check(await owner.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token }), 'Owner test session');
  const name = `Superior verification ${randomUUID()}`;
  const created = check(await owner.from('superior_projects').insert({ name }).select('id').single(), 'Owner insert');
  projectId = created.id;
  check(await owner.from('superior_projects').update({ description: 'Temporary automated isolation check' }).eq('id', projectId), 'Owner update');
  assert.equal(check(await owner.from('superior_projects').select('id').eq('id', projectId), 'Owner read').length, 1);
  const password = randomBytes(36).toString('base64url');
  const email = `superior-verification-${randomUUID()}@example.invalid`;
  const user = check(await admin.auth.admin.createUser({ email, password, email_confirm: true }), 'Disposable second user');
  testUserId = user.user.id;
  check(await outsider.auth.signInWithPassword({ email, password }), 'Password authentication');
  assert.equal(check(await outsider.from('superior_projects').select('id').eq('id', projectId), 'Second-user read').length, 0);
  const denied = await outsider.from('superior_projects').insert({ name: 'Unauthorised verification row' });
  assert.equal(denied.error?.code, '42501', 'Second-user writes must be denied');
  check(await outsider.from('superior_projects').update({ name: 'Forbidden update' }).eq('id', projectId), 'Second-user update denial');
  assert.equal(check(await owner.from('superior_projects').select('name').eq('id', projectId).single(), 'Owner re-read').name, name);
  const factor = check(await outsider.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Disposable verification' }), 'TOTP enrolment');
  check(await outsider.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) }), 'TOTP verification');
  assert.equal(check(await outsider.auth.mfa.getAuthenticatorAssuranceLevel(), 'MFA assurance').currentLevel, 'aal2');
  assert.equal(check(await outsider.from('superior_projects').select('id').eq('id', projectId), 'Second-user AAL2 denial').length, 0);
  check(await owner.auth.refreshSession(), 'Session refresh');
  assert.equal(check(await owner.auth.getUser(), 'Refreshed identity').user.id, ownerId);
  console.log('PASS: live owner CRUD, second-user read/write denial, password auth, TOTP verification and session refresh. Owner session was service-assisted; owner password was not accessed.');
} finally {
  const cleanupErrors = [];
  if (projectId) {
    if ((await admin.from('superior_projects').delete().eq('id', projectId)).error) cleanupErrors.push('test project');
    const events = await admin.from('superior_events').select('id').eq('data->>entity_id',projectId);
    if (events.error) cleanupErrors.push('test event lookup');
    const eventIds = (events.data??[]).map(event=>event.id);
    if (eventIds.length && (await admin.from('superior_events').delete().in('id',eventIds)).error) cleanupErrors.push('test events');
    if ((await admin.from('superior_audit_log').delete().in('entity_id',[projectId,...eventIds])).error) cleanupErrors.push('test audit rows');
  }
  if (testUserId && (await admin.auth.admin.deleteUser(testUserId)).error) cleanupErrors.push('disposable Auth user');
  await owner.auth.signOut({ scope: 'local' });
  await outsider.auth.signOut({ scope: 'local' });
  if (cleanupErrors.length) throw new Error(`Verification cleanup failed: ${cleanupErrors.join(', ')}.`);
  console.log('PASS: temporary verification records and disposable identity removed.');
}
