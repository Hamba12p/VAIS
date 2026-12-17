import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createClient} from './client.mjs';
import {required} from './env.mjs';
import {config,profileRoot,readJson} from '../../tools/superior-agent/src/store.mjs';
import {tokenFor} from '../../tools/superior-agent/src/store.mjs';
import {gatewayFetch} from '../../tools/superior-agent/src/transport.mjs';
import {assertNoSecrets,redactSecrets} from '../../tools/superior-agent/src/shared.mjs';

// Explicit owner maintenance. Reads accepted snapshots; writes only through the scoped agent gateway.
const apply=process.argv.includes('--apply');const settings=config();if(!settings||settings.paused)throw new Error('Superior is unavailable or paused.');
const sync=readJson(path.join(profileRoot(),'context-sync.json'));if(sync?.mode!=='apply')throw new Error('Apply repository context before profiling.');
const db=createClient(required('NEXT_PUBLIC_SUPABASE_URL'),required('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
const result=await db.from('superior_projects').select('id,name,description,status').eq('description','').eq('status','draft').limit(1000);if(result.error)throw new Error('Project lookup failed.');
const outcomes=[];
async function call(name,args){
  if(config()?.paused)throw new Error('Paused');
  assertNoSecrets(args);
  for(let attempt=0;attempt<3;attempt++){
    await new Promise(resolve=>setTimeout(resolve,attempt?5000:1000));
    if(config()?.paused)throw new Error('Paused');
    try{
      const response=await gatewayFetch(new URL('/api/superior/mcp',settings.url),{method:'POST',headers:{Authorization:`Bearer ${tokenFor('codex')}`,'Content-Type':'application/json','MCP-Protocol-Version':'2025-11-25'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),signal:AbortSignal.timeout(25000)});
      if(!response.ok){if((response.status===429||response.status>=500)&&attempt<2)continue;throw new Error(`HTTP_${response.status}`);}
      const body=await response.json();if(body.error||body.result?.isError)throw new Error('Gateway rejected operation');return JSON.parse(body.result.content[0].text).data;
    }catch(error){if(attempt===2||/^HTTP_4/.test(error.message)||error.message==='Gateway rejected operation')throw error;}
  }
}
for(const project of result.data){
  const record=sync.records.find(r=>r.project_id===project.id&&['accepted','unchanged'].includes(r.status));if(!record)continue;
  const found=await db.from('superior_repos').select('id,facts,fingerprint,root_commit_sha,remote,local_path_hash').eq('project_id',project.id).eq('fingerprint',record.fingerprint).single();if(found.error){outcomes.push({project:project.name,status:'unavailable'});continue;}
  const repo=found.data;const context=repo.facts?.context;if(!context){outcomes.push({project:project.name,status:'missing_context'});continue;}
  const overview=context.documents.find(d=>/readme/i.test(d.source))??context.documents[0];
  const description=redactSecrets(`${project.name}: local repository context.\n\n${overview?`Source overview from ${overview.source}, observed ${repo.facts.observed_at}:\n${overview.excerpt}`:'No eligible overview document was available in this bounded scan.'}\n\nRecorded source inventory: ${context.documents.length} documents, ${context.packages.length} package manifests, ${context.routes.length} route files, ${context.modules.length} source modules and ${context.candidates.length} documented work candidates. ${context.coverage.partial?'The index is partial; capture limits and source references are available in Source context.':'See Source context for source references.'} Runtime, deployment and task completion are not inferred from source files.`);
  if(!apply){outcomes.push({project:project.name,status:'preview',characters:description.length});continue;}
  let sessionId;
  try{
    const started=await call('start_session',{repo:{name:project.name,root_commit_sha:repo.root_commit_sha,remote:repo.remote??'',local_path_hash:repo.local_path_hash},idempotency_key:randomUUID()});
    if(started.project_id!==project.id)throw new Error('Repository identity mismatch');sessionId=started.session_id;
    // Recheck immediately before replacing an empty description; established profiles are retained.
    const current=await db.from('superior_projects').select('description').eq('id',project.id).single();if(current.error||current.data.description!=='')throw new Error('Profile changed during refresh');
    await call('profile_project',{session_id:sessionId,description,idempotency_key:randomUUID()});
    const ended=await call('end_session',{session_id:sessionId,summary:'Filled the previously empty draft description from its accepted source snapshot. Source facts and coverage remain explicit; no task completion was inferred.',next_steps:'Review the source context and documented work candidates before accepting them into the backlog.',idempotency_key:randomUUID()});
    if(!ended.handoff_id)throw new Error('Handoff not confirmed');outcomes.push({project:project.name,status:'profiled',handoff_id:ended.handoff_id});
  }catch(error){outcomes.push({project:project.name,status:'incomplete',session_id:sessionId??null,error:/^HTTP_\d+$/.test(error.message)?error.message:'Operation unavailable or changed state'});}
  process.stdout.write(JSON.stringify(outcomes.at(-1))+'\n');
}
fs.mkdirSync('.tmp',{recursive:true});fs.writeFileSync('.tmp/superior-context-profiles.json',JSON.stringify({at:new Date().toISOString(),apply,outcomes},null,2));
console.log(JSON.stringify({profiled:outcomes.filter(o=>o.status==='profiled').length,preview:outcomes.filter(o=>o.status==='preview').length,incomplete:outcomes.filter(o=>!['profiled','preview'].includes(o.status)).length}));
