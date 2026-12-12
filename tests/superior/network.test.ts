import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createResilientFetch } from '../../utils/supabase/fetch.mjs';
test('transient reads retry once but writes and cancelled calls never replay',async()=>{
  let calls=0;
  const read=createResilientFetch(async()=>{calls++;if(calls===1) throw new TypeError('Transport failure');return new Response('ok');});
  assert.equal(await (await read('https://example.com')).text(),'ok');assert.equal(calls,2);
  calls=0;
  const fail=createResilientFetch(async()=>{calls++;throw new TypeError('Transport failure');});
  await assert.rejects(fail('https://example.com',{method:'POST',body:'{}'}));assert.equal(calls,1);
  const controller=new AbortController();controller.abort();calls=0;
  await assert.rejects(fail('https://example.com',{signal:controller.signal}));assert.equal(calls,1);
});
