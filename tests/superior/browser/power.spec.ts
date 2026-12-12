import { test,expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { serverTransport } from '../../../utils/supabase/transport';
import { resilientFetch } from '../../../utils/supabase/fetch.mjs';
test('live calendar bearer access is revocable and backup requires owner authentication',async({request})=>{
  test.skip(process.env.SUPERIOR_TEST_LIVE!=='1','Requires live verification mode.');test.setTimeout(90000);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:serverTransport},global:{fetch:resilientFetch}});
  const project=randomUUID();const credential=randomUUID();const token=randomBytes(32).toString('base64url');const title=`Calendar verification ${randomUUID().slice(0,8)}`;
  try {
    if((await admin.from('superior_projects').insert({id:project,name:title,due_on:'2027-01-15'})).error)throw new Error('Calendar fixture unavailable.');
    if((await admin.from('superior_calendar_tokens').insert({id:credential,token_hash:createHash('sha256').update(token).digest('hex'),expires_at:new Date(Date.now()+3600000).toISOString()})).error)throw new Error('Calendar token fixture unavailable.');
    const result=await request.get(`/api/superior/calendar?token=${token}`);expect(result.status()).toBe(200);const text=await result.text();expect(text.includes(title)).toBe(true);expect(text.includes('DTSTART;VALUE=DATE:20270115')).toBe(true);
    expect((await request.get('/api/superior/backup')).status()).toBe(401);
    if((await admin.from('superior_calendar_tokens').update({revoked_at:new Date().toISOString()}).eq('id',credential)).error)throw new Error('Calendar revocation failed.');expect((await request.get(`/api/superior/calendar?token=${token}`)).status()).toBe(401);
  }finally {
    if((await admin.from('superior_projects').delete().eq('id',project)).error)throw new Error('Calendar project cleanup failed.');if((await admin.from('superior_calendar_tokens').delete().eq('id',credential)).error)throw new Error('Calendar token cleanup failed.');
    const events=await admin.from('superior_events').select('id').eq('data->>entity_id',project);if(events.error)throw new Error('Calendar event cleanup lookup failed.');const ids=events.data.map(e=>e.id);if(ids.length&&(await admin.from('superior_events').delete().in('id',ids)).error)throw new Error('Calendar event cleanup failed.');if((await admin.from('superior_audit_log').delete().in('entity_id',[project,credential,...ids])).error)throw new Error('Calendar audit cleanup failed.');
  }
});
test('PWA manifest and worker provide an offline notice without storing private pages',async({page,context,request})=>{
  const manifest=await request.get('/superior-manifest.webmanifest');expect(manifest.status()).toBe(200);expect((await manifest.json()).start_url).toBe('/superior');expect((await request.get('/superior-icon-192.png')).status()).toBe(200);
  await page.goto('/superior/login');await page.evaluate(async()=>{await navigator.serviceWorker.register('/superior-sw.js',{scope:'/superior'});await navigator.serviceWorker.ready;});await page.reload();
  await context.setOffline(true);try{await page.goto('/superior/login');await expect(page.getByRole('heading',{name:'Connection required',exact:true})).toBeVisible();expect(await page.evaluate(async()=>(await caches.keys()).length)).toBe(0);}finally{await context.setOffline(false);}
});
