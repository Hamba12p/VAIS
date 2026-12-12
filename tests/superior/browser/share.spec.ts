import { test,expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { serverTransport } from '../../../utils/supabase/transport';
import { resilientFetch } from '../../../utils/supabase/fetch.mjs';
test('live public report snapshots stay immutable, escaped and revocable',async({page,request})=>{
  test.skip(process.env.SUPERIOR_TEST_LIVE!=='1','Requires live verification mode.');test.setTimeout(120000);
  const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:serverTransport},global:{fetch:resilientFetch}});
  const report=randomUUID();const share=randomUUID();const expiring=randomUUID();const token=randomBytes(32).toString('base64url');const expiryToken=randomBytes(32).toString('base64url');const title=`Share verification ${randomUUID().slice(0,8)}`;const body='Original approved snapshot\n<script>window.superiorInjected=true</script>';
  try {
    const created=await admin.from('superior_reports').insert({id:report,kind:'client_weekly',title,body,approved_at:new Date().toISOString()});if(created.error)throw new Error('Report fixture unavailable.');
    const shared=await admin.from('superior_report_shares').insert({id:share,report_id:report,token_hash:createHash('sha256').update(token).digest('hex'),title:'',body:'',kind:'',expires_at:new Date(Date.now()+3600000).toISOString()});if(shared.error)throw new Error('Share fixture unavailable.');
    const expiry=await admin.from('superior_report_shares').insert({id:expiring,report_id:report,token_hash:createHash('sha256').update(expiryToken).digest('hex'),title:'',body:'',kind:'',expires_at:new Date(Date.now()+5000).toISOString()});if(expiry.error)throw new Error('Expiry fixture unavailable.');
    await page.goto(`/superior/share/${token}`);await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();await expect(page.getByText('Original approved snapshot',{exact:true})).toBeVisible();expect(await page.evaluate(()=>Object.hasOwn(window,'superiorInjected'))).toBe(false);
    const revised=await admin.from('superior_reports').update({body:'New private revision'}).eq('id',report);if(revised.error)throw new Error('Snapshot revision fixture failed.');
    await page.reload();await expect(page.getByText('Original approved snapshot',{exact:true})).toBeVisible();await expect(page.getByText('New private revision',{exact:true})).toHaveCount(0);
    expect((await request.get('/superior/share/'+'x'.repeat(43))).status()).toBe(404);
    const revoked=await admin.from('superior_report_shares').update({revoked_at:new Date().toISOString()}).eq('id',share);if(revoked.error)throw new Error('Share revocation failed.');expect((await request.get(`/superior/share/${token}`)).status()).toBe(404);
    await expect.poll(async()=>(await request.get(`/superior/share/${expiryToken}`)).status(),{timeout:10000}).toBe(404);
  }finally {
    if((await admin.from('superior_reports').delete().eq('id',report)).error)throw new Error('Report fixture cleanup failed.');
    const events=await admin.from('superior_events').select('id').eq('data->>entity_id',report);if(events.error)throw new Error('Report event cleanup lookup failed.');const ids=events.data.map(e=>e.id);
    if(ids.length&&(await admin.from('superior_events').delete().in('id',ids)).error)throw new Error('Report event cleanup failed.');
    if((await admin.from('superior_audit_log').delete().in('entity_id',[report,share,expiring,...ids])).error)throw new Error('Report audit cleanup failed.');
  }
});
