import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { updateSession } from '../../utils/supabase/middleware';

test('proxy denies unconfigured access, redirects anonymous pages and rejects anonymous API calls', async () => {
  const original = { owner: process.env.OWNER_UID, url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  try {
    delete process.env.OWNER_UID;
    assert.equal((await updateSession(new NextRequest('http://localhost/superior'))).status, 503);
    process.env.OWNER_UID = '11111111-1111-4111-8111-111111111111';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fixture.invalid';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'fixture-publishable-key';
    const redirect = await updateSession(new NextRequest('http://localhost/superior'));
    assert.equal(redirect.status, 307);
    assert.ok(redirect.headers.get('location')?.startsWith('http://localhost/superior/login'));
    assert.match(redirect.headers.get('cache-control')!, /no-store/);
    assert.match(redirect.headers.get('x-robots-tag')!, /noindex/);
    assert.equal((await updateSession(new NextRequest('http://localhost/api/superior/projects'))).status, 401);
    assert.equal((await updateSession(new NextRequest('http://localhost/superior/login'))).status, 200);
  } finally {
    for (const [name, value] of Object.entries({ OWNER_UID: original.owner, NEXT_PUBLIC_SUPABASE_URL: original.url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: original.key })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
