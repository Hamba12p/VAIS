import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { randomUUID } from 'node:crypto';
import { serverTransport } from '../../../utils/supabase/transport';
import { localDay } from '../../../lib/superior/presentation';
import { resilientFetch } from '../../../utils/supabase/fetch.mjs';

test('live owner project and item flows, search, quick capture and deletion', async ({ page, context }) => {
  test.skip(process.env.SUPERIOR_TEST_LIVE !== '1','Requires explicit live verification mode.');
  test.setTimeout(180000);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL!; const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const boundedFetch: typeof fetch = resilientFetch;
  const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:serverTransport},global:{fetch:boundedFetch}});
  const cookies = new Map<string,{name:string;value:string;options:CookieOptions}>();
  const owner=createServerClient(url,key,{realtime:{transport:serverTransport},global:{fetch:boundedFetch},cookies:{getAll:()=>[...cookies.values()],setAll:values=>values.forEach(c=>cookies.set(c.name,c))}});
  const profile=await admin.auth.admin.getUserById(process.env.OWNER_UID!);
  if (profile.error || !profile.data.user.email) throw new Error('Owner lookup failed.');
  test.skip(profile.data.user.factors?.some(factor=>factor.status==='verified')===true,'Owner MFA is enabled. Interactive owner UI validation is required; automation does not alter factors or bypass assurance.');
  const link=await admin.auth.admin.generateLink({type:'magiclink',email:profile.data.user.email});
  if (link.error) throw new Error('Could not generate the non-emailed test session.');
  const login=await owner.auth.verifyOtp({type:'magiclink',token_hash:link.data.properties.hashed_token});
  if (login.error) throw new Error('Could not establish the owner test session.');
  await context.addCookies([...cookies.values()].map(c=>({name:c.name,value:c.value,domain:'127.0.0.1',path:c.options.path??'/',httpOnly:false,secure:false,sameSite:'Lax' as const})));
  const tag=randomUUID().slice(0,8);const name=`Browser verification ${tag}`;let projectId:string|undefined;let entityIds:string[]=[];let cronJob:string|undefined;
  const reviewRepoId=randomUUID();
  try {
    await page.goto('/superior/projects/new');
    await page.getByLabel('Project name',{exact:true}).fill(name);
    await page.getByLabel('Description',{exact:true}).fill('Temporary browser verification.');
    await page.getByRole('button',{name:'Save project',exact:true}).click();
    await page.waitForURL(/\/superior\/projects\/[a-f0-9-]{36}$/);
    projectId=page.url().split('/').at(-1)!;entityIds=[projectId];
    await expect(page.getByRole('heading',{level:1})).toHaveText(name);
    console.info('Verified project creation.');
    await page.getByText('Add an item',{exact:true}).click();
    const itemForm=page.locator('details[open] form');
    await itemForm.getByLabel('Title',{exact:true}).fill(`Recorded task ${tag}`);
    await itemForm.getByRole('button',{name:'Save item',exact:true}).click();
    await page.getByRole('link',{name:`Recorded task ${tag}`,exact:true}).click();
    await page.getByRole('button',{name:'Approve as verified',exact:true}).click();
    await expect(page.getByText('Verification: verified',{exact:true})).toBeVisible();
    await page.getByRole('link',{name:'Back to project',exact:true}).click();
    for (const view of ['list','timeline','board']) {
      await page.getByRole('navigation',{name:'Item views'}).getByRole('link',{name:view,exact:true}).click();
      await expect(page.getByRole('link',{name:`Recorded task ${tag}`,exact:true})).toBeVisible();
    }
    await page.keyboard.press('Control+k');
    await page.getByLabel('Search text',{exact:true}).fill('Recorded');
    await expect(page.getByRole('dialog',{name:'Search workspace'}).getByRole('link',{name:new RegExp(`Recorded task ${tag}`)})).toBeVisible();
    await page.getByRole('button',{name:'Close search',exact:true}).click();
    console.info('Verified item approval, views and search.');
    await page.keyboard.press('c');
    const capture=page.getByRole('dialog',{name:'Quick capture',exact:true});
    await expect(capture).toBeVisible();
    await capture.getByLabel('Title',{exact:true}).fill(`Captured item ${tag}`);
    await capture.getByRole('combobox',{name:'Recent project',exact:true}).selectOption(projectId);
    expect(await capture.locator('form').evaluate(form=>(form as HTMLFormElement).checkValidity())).toBe(true);
    console.info('Quick capture is open with valid inputs.');
    await capture.getByRole('button',{name:'Save item',exact:true}).click();
    await expect(page.getByRole('link',{name:`Captured item ${tag}`,exact:true})).toBeVisible();
    console.info('Verified quick capture submission.');
    const records=await admin.from('superior_items').select('id').eq('project_id',projectId);
    if(records.error) throw new Error('Could not inspect verification records.');
    entityIds.push(...records.data.map(i=>i.id));
    const overview=await owner.from('superior_project_overview').select('item_count,verified_weight,total_weight').eq('id',projectId).single();
    expect(overview.error).toBeNull();if(!overview.data) throw new Error('Missing portfolio overview.');expect(Number(overview.data.item_count)).toBe(2);expect(Number(overview.data.verified_weight)).toBe(1);
    const reviewRepo=await admin.from('superior_repos').insert({id:reviewRepoId,project_id:projectId,fingerprint:`browser-review-${tag}`,remote:`github.com/superior-verification/${tag}`});if(reviewRepo.error)throw new Error('Review fixture unavailable.');entityIds.push(reviewRepoId);
    await page.goto('/superior/review');const repository=page.locator('article').filter({hasText:`github.com/superior-verification/${tag}`});await repository.getByRole('button',{name:'Adopt',exact:true}).click();await expect(repository).toHaveCount(0);
    const adopted=await admin.from('superior_repos').select('status').eq('id',reviewRepoId).single();expect(adopted.data?.status).toBe('adopted');
    await page.goto(`/superior/projects/${projectId}/sessions`);await expect(page.getByRole('heading',{name:'Session timeline',exact:true})).toBeVisible();
    await page.goto(`/superior/projects/${projectId}`);console.info('Verified repository adoption and session timeline rendering.');
    await page.getByRole('navigation',{name:'Project tabs'}).getByRole('link',{name:'Infrastructure',exact:true}).click();
    await page.getByRole('textbox',{name:'Name',exact:true}).fill(`Verification endpoint ${tag}`);
    await page.getByRole('textbox',{name:'URL',exact:true}).fill('https://example.com');
    await page.getByRole('spinbutton',{name:'Monthly cost',exact:true}).fill('1000');
    await page.getByRole('textbox',{name:/Environment variable names/}).fill('EXAMPLE_API_KEY\nEXAMPLE_URL');
    await page.getByRole('checkbox',{name:'Enable scheduled HTTPS availability checks',exact:true}).check();
    const savedAsset=page.waitForResponse(response=>response.request().method()==='POST' && new URL(response.url()).pathname.endsWith('/assets'));
    await page.getByRole('button',{name:'Save asset',exact:true}).click();
    expect((await savedAsset).status()).toBeLessThan(400);
    await expect(page.getByRole('heading',{name:`Verification endpoint ${tag}`,exact:true})).toBeVisible();
    await expect(page.getByText('UGX 1,000',{exact:true})).toBeVisible();
    cronJob=`checks:${process.env.SUPERIOR_TEST_JOB_NAMESPACE}:${localDay()}`;
    const run=await fetch('http://127.0.0.1:3217/api/superior/cron/daily',{headers:{Authorization:`Bearer ${process.env.CRON_SECRET}`},signal:AbortSignal.timeout(65000)});
    expect(run.status).toBe(200);expect((await run.json()).checked).toBeGreaterThan(0);
    const duplicate=await fetch('http://127.0.0.1:3217/api/superior/cron/daily',{headers:{Authorization:`Bearer ${process.env.CRON_SECRET}`},signal:AbortSignal.timeout(15000)});
    expect((await duplicate.json()).skipped).toBe(true);
    await page.reload();await expect(page.getByText('No check recorded yet.',{exact:true})).toHaveCount(0);
    console.info('Verified asset costs, scheduled check persistence and duplicate suppression.');
    const assets=await admin.from('superior_assets').select('id').eq('project_id',projectId);if(assets.error) throw new Error('Asset cleanup lookup failed.');
    const assetIds=assets.data.map(a=>a.id);entityIds.push(...assetIds);
    if(assetIds.length) {const checks=await admin.from('superior_checks').select('id').in('asset_id',assetIds);if(checks.error) throw new Error('Check cleanup lookup failed.');entityIds.push(...checks.data.map(c=>c.id));}
    await page.getByRole('link',{name,exact:true}).click();
    await page.getByRole('navigation',{name:'Project tabs'}).getByRole('link',{name:'Settings',exact:true}).click();
    await page.getByLabel('I want to permanently delete this project.',{exact:true}).check();
    await page.getByRole('button',{name:'Delete project',exact:true}).click();
    await page.waitForURL('**/superior');
    await expect(page.getByRole('heading',{name,exact:true})).toHaveCount(0);
  } finally {
    if (projectId) {
      if((await admin.from('superior_repos').delete().eq('id',reviewRepoId)).error)throw new Error('Review repository cleanup failed.');
      const remaining=await admin.from('superior_items').select('id').eq('project_id',projectId);
      entityIds=[...new Set([...entityIds,...(remaining.data??[]).map(i=>i.id)])];
      const assets=await admin.from('superior_assets').select('id').eq('project_id',projectId);
      const assetIds=(assets.data??[]).map(a=>a.id);entityIds.push(...assetIds);
      if(assetIds.length) {const checks=await admin.from('superior_checks').select('id').in('asset_id',assetIds);entityIds.push(...(checks.data??[]).map(c=>c.id));}
      const removed=await admin.from('superior_projects').delete().eq('id',projectId);
      if(removed.error) throw new Error('Could not remove the test project.');
      const events=await admin.from('superior_events').select('id').in('data->>entity_id',entityIds);
      if(events.error) throw new Error('Could not inspect test activity for cleanup.');
      const eventIds=events.data.map(e=>e.id);
      if(eventIds.length && (await admin.from('superior_events').delete().in('id',eventIds)).error) throw new Error('Could not remove test activity.');
      if((await admin.from('superior_audit_log').delete().in('entity_id',[...entityIds,...eventIds])).error) throw new Error('Could not remove test audit records.');
    }
    if(cronJob && process.env.SUPABASE_ACCESS_TOKEN) {
      const ref=new URL(url).hostname.split('.')[0];
      const cleanup=await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`,{method:'POST',headers:{Authorization:`Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({query:'delete from superior_private.job_leases where name=$1',parameters:[cronJob],read_only:false}),signal:AbortSignal.timeout(15000)});
      if(!cleanup.ok) throw new Error('Could not remove the test job lease.');
    }
    await owner.auth.signOut({scope:'local'});
  }
});
