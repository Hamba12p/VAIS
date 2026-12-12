import { test,expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { createHash,createHmac,randomBytes,randomUUID } from 'node:crypto';
import { serverTransport } from '../../../utils/supabase/transport';
import { scopes } from '../../../lib/superior/agent-permissions';
import { repoFingerprint } from '../../../lib/superior/repo';
import { resilientFetch } from '../../../utils/supabase/fetch.mjs';

test('live MCP client validates both protocol eras and scoped idempotent writes',async()=>{
  test.skip(process.env.SUPERIOR_TEST_LIVE!=='1','Requires explicit live verification mode.');
  test.setTimeout(180000);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL!;const tag=randomUUID().slice(0,8);
  const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:serverTransport},global:{fetch:resilientFetch}});
  const tokenIds=[randomUUID(),randomUUID()];
  const tokens=['codex','copilot'].map(actor=>`spr_${actor}_${randomBytes(32).toString('base64url')}`);
  const repo={name:`Gateway verification ${tag}`,root_commit_sha:randomBytes(20).toString('hex'),remote:`https://github.com/superior-verification/verification-${tag}.git`,local_path_hash:randomBytes(32).toString('hex')};
  const webhookDelivery=randomUUID();
  const fingerprint=repoFingerprint(repo.root_commit_sha,repo.remote,repo.local_path_hash);
  let counter=0;let projectId:string|undefined;const extraProject=randomUUID();
  const rpc=async(method:string,params:Record<string,unknown>={},index=0,modern=false,overrides:Record<string,string>={})=>{
    const meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientInfo':{name:'Superior verification',version:'1'},'io.modelcontextprotocol/clientCapabilities':{}};
    const response=await fetch('http://127.0.0.1:3217/api/superior/mcp',{method:'POST',headers:{Authorization:`Bearer ${tokens[index]}`,'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':modern?'2026-07-28':'2025-11-25',...(modern?{'Mcp-Method':method,...(method==='tools/call'?{'Mcp-Name':String(params.name)}:{})}:{}),...overrides},body:JSON.stringify({jsonrpc:'2.0',id:++counter,method,params:modern?{...params,_meta:meta}:params}),signal:AbortSignal.timeout(20000)});
    return {status:response.status,body:await response.json()};
  };
  const call=async(name:string,args:Record<string,unknown>,index=0,modern=false)=>{
    const response=await rpc('tools/call',{name,arguments:args},index,modern);
    expect(response.status).toBe(200);expect(response.body.result?.isError).toBe(false);
    const content=JSON.parse(response.body.result.content[0].text);expect(content.classification).toBe('untrusted_project_data');return content.data;
  };
  const key=(name:string)=>`gateway-${tag}-${name}`;
  try {
    for(let index=0;index<2;index++) {
      const fixture={id:tokenIds[index],owner_uid:process.env.OWNER_UID!,name:`Gateway verification ${tag}`,actor:index?'copilot':'codex',token_hash:createHash('sha256').update(tokens[index]).digest('hex'),scopes:[...scopes],expires_at:new Date(Date.now()+3600000).toISOString()};
      for(let attempt=0;attempt<3;attempt++) {
        const inserted=await admin.from('superior_agent_tokens').upsert(fixture,{onConflict:'id'});
        if(!inserted.error)break;
        if(attempt===2)throw new Error(`Verification token fixture unavailable: HTTP ${inserted.status}, code ${inserted.error.code||'transport'}`);
      }
    }
    const anonymous=await fetch('http://127.0.0.1:3217/api/superior/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});expect(anonymous.status).toBe(401);
    const init=await rpc('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'verification',version:'1'},capabilities:{}});expect(init.body.result.protocolVersion).toBe('2025-11-25');
    const tools=await rpc('tools/list');expect(tools.body.result.tools).toHaveLength(8);
    const discovery=await rpc('server/discover',{},0,true);expect(discovery.body.result.supportedVersions).toContain('2026-07-28');
    const mismatch=await rpc('tools/list',{},0,true,{'Mcp-Method':'ping'});expect(mismatch.status).toBe(400);expect(mismatch.body.error.code).toBe(-32020);
    const first=await call('start_session',{repo,branch:'main',idempotency_key:key('start')});projectId=first.project_id;
    const facts={observed_at:new Date().toISOString(),readme:'Temporary discovery validation',dependencies:['next','@supabase/supabase-js'],tree:['package.json'],ci_files:[],deploy_files:['vercel.json'],env_names:['NEXT_PUBLIC_SUPABASE_URL'],git:{head:repo.root_commit_sha,branch:'main',changed_files:0,diff_stat:'',commit_count:1},truncated:false,errors:[]};
    const discover=async()=>fetch('http://127.0.0.1:3217/api/superior/discover',{method:'POST',headers:{Authorization:`Bearer ${tokens[0]}`,'Content-Type':'application/json'},body:JSON.stringify({repo,branch:'main',idempotency_key:key('start'),host_session_id:`native-${tag}`,facts})});
    const discoveryResponse=await discover();expect(discoveryResponse.status).toBe(200);const registered=await discoveryResponse.json();expect(registered.data.session_id).toBe(first.session_id);expect(registered.data.needs_profile).toBe(true);
    expect((await (await discover()).json()).data.session_id).toBe(first.session_id);
    const detected=await admin.from('superior_assets').select('name,check_enabled,environment').eq('project_id',projectId!);expect(detected.error).toBeNull();expect(detected.data).toHaveLength(3);expect(detected.data?.every(a=>!a.check_enabled&&a.environment==='unspecified')).toBe(true);
    const webhookBody=JSON.stringify({repository:{full_name:`superior-verification/verification-${tag}`,html_url:repo.remote.slice(0,-4)},ref:'refs/heads/main',after:repo.root_commit_sha,before:'0'.repeat(40)});
    const webhook=async(signature:string)=>fetch('http://127.0.0.1:3217/api/superior/github',{method:'POST',headers:{'Content-Type':'application/json','X-GitHub-Delivery':webhookDelivery,'X-GitHub-Event':'push','X-Hub-Signature-256':signature},body:webhookBody});
    expect((await webhook('sha256='+'0'.repeat(64))).status).toBe(401);
    const signature='sha256='+createHmac('sha256',process.env.GITHUB_WEBHOOK_SECRET!).update(webhookBody).digest('hex');
    expect((await (await webhook(signature)).json()).recorded).toBe(true);expect((await (await webhook(signature)).json()).duplicate).toBe(true);
    const repeat=await call('start_session',{repo,branch:'main',idempotency_key:key('start')});expect(repeat.session_id).toBe(first.session_id);
    const second=await call('start_session',{repo,branch:'main',idempotency_key:key('second')},1,true);expect(second.project_id).toBe(projectId);expect(second.collisions.length).toBeGreaterThan(0);
    const item=await call('create_item',{session_id:first.session_id,title:'Reported work',kind:'task',status:'done',idempotency_key:key('item')});
    await call('log',{session_id:first.session_id,kind:'verification.report',summary:'Temporary gateway verification event',idempotency_key:key('log')});
    await call('register_asset',{session_id:first.session_id,name:'Verification service',kind:'service',url:'https://example.com',env_names:['EXAMPLE_API_KEY'],idempotency_key:key('asset')});
    await call('profile_project',{session_id:first.session_id,description:'Temporary gateway verification project',idempotency_key:key('profile')});
    const brief=await call('get_brief',{project_id:projectId},1,true);const open=brief.open_items.find((i:{id:string})=>i.id===item.item_id);expect(open.verification_status).toBe('claimed_done');
    const update={session_id:first.session_id,item_id:item.item_id,expected_updated_at:open.updated_at,title:'Updated reported work',status:'active',idempotency_key:key('update')};
    const changed=await call('update_item',update);expect(changed.verification_status).toBe('open');expect(await call('update_item',update)).toEqual(changed);
    const stale=await rpc('tools/call',{name:'update_item',arguments:{...update,idempotency_key:key('stale')}});expect(stale.body.result.isError).toBe(true);
    await call('end_session',{session_id:first.session_id,summary:'Temporary gateway validation finished',next_steps:'Review the captured evidence',idempotency_key:key('end')});
    const fallback=await fetch('http://127.0.0.1:3217/api/superior/ingest',{method:'POST',headers:{Authorization:`Bearer ${tokens[0]}`,'Content-Type':'application/json'},body:JSON.stringify({tool:'end_session',arguments:{session_id:first.session_id,summary:'Automatic fallback',next_steps:'Review',idempotency_key:key('fallback-end')}})});expect(fallback.status).toBe(200);
    const handoff=await call('get_brief',{project_id:projectId},1);expect(handoff.last_handoff.summary).toBe('Temporary gateway validation finished');
    await call('end_session',{session_id:second.session_id,summary:'Cross-agent handoff read',next_steps:'No further test work',idempotency_key:key('second-end')},1);
    const extra=await admin.from('superior_projects').insert({id:extraProject,name:`Gateway scope verification ${tag}`});if(extra.error) throw new Error('Unable to create scope fixture.');
    const scoped=await admin.from('superior_agent_tokens').update({project_ids:[extraProject]}).eq('id',tokenIds[1]);if(scoped.error) throw new Error('Unable to narrow test scope.');
    const denied=await rpc('tools/call',{name:'get_brief',arguments:{project_id:projectId}},1);expect(denied.body.result.isError).toBe(true);
    const revoked=await admin.from('superior_agent_tokens').update({revoked_at:new Date().toISOString()}).eq('id',tokenIds[0]);if(revoked.error) throw new Error('Unable to revoke test token.');
    expect((await rpc('tools/list')).status).toBe(401);
    console.info('Verified discovery, detected assets, modern and legacy MCP, all eight tools, collisions, preserved cross-agent handoff, idempotency, scope denial and revocation.');
  } finally {
    const repoRows=await admin.from('superior_repos').select('id,project_id').eq('fingerprint',fingerprint);
    if(repoRows.error) throw new Error('Verification cleanup lookup failed.');
    const projects=[...new Set([extraProject,...(projectId?[projectId]:[]),...repoRows.data.map(r=>r.project_id).filter((id):id is string=>Boolean(id))])];
    const ids=[...projects,...tokenIds,...repoRows.data.map(r=>r.id)];
    for(const table of ['superior_items','superior_assets','superior_sessions','superior_handoffs'] as const) {const rows=await admin.from(table).select('id').in('project_id',projects);if(rows.error) throw new Error('Cleanup lookup failed.');ids.push(...rows.data.map(r=>r.id));}
    const explicit=await admin.from('superior_events').select('id').or(`idempotency_key.like.gateway-${tag}-%,idempotency_key.eq.github:${webhookDelivery}`);if(explicit.error) throw new Error('Event cleanup lookup failed.');
    if((await admin.from('superior_projects').delete().in('id',projects)).error) throw new Error('Project cleanup failed.');
    if(repoRows.data.length && (await admin.from('superior_repos').delete().in('id',repoRows.data.map(r=>r.id))).error) throw new Error('Repository cleanup failed.');
    if((await admin.from('superior_agent_tokens').delete().in('id',tokenIds)).error) throw new Error('Token cleanup failed.');
    const events=await admin.from('superior_events').select('id').in('data->>entity_id',ids);if(events.error) throw new Error('Event cleanup failed.');
    const eventIds=[...new Set([...explicit.data.map(e=>e.id),...events.data.map(e=>e.id)])];
    if(eventIds.length && (await admin.from('superior_events').delete().in('id',eventIds)).error) throw new Error('Event cleanup failed.');
    if((await admin.from('superior_audit_log').delete().in('entity_id',[...ids,...eventIds])).error) throw new Error('Audit cleanup failed.');
    const ref=new URL(url).hostname.split('.')[0];
    for(let attempt=0;attempt<3;attempt++) {
      try {
        const cleanup=await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`,{method:'POST',headers:{Authorization:`Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`,'Content-Type':'application/json'},body:JSON.stringify({query:"with removed as (delete from superior_private.webhook_receipts where delivery=$1::uuid) delete from superior_private.agent_requests where operation_key ~ '^(discovery:)?gateway-[a-f0-9]{8}-' and not exists(select 1 from public.superior_projects where id=project_id)",parameters:[webhookDelivery],read_only:false}),signal:AbortSignal.timeout(15000)});
        if(!cleanup.ok) throw new Error('Idempotency cleanup failed.');break;
      }catch{if(attempt===2)throw new Error('Idempotency cleanup unavailable after three bounded attempts.');}
    }
  }
});
