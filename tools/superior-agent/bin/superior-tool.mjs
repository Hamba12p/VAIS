#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { config,tokenFor,stateForHost,markRemoteClosed } from '../src/store.mjs';
import { start } from '../src/hooks.mjs';
import { gatewayFetch } from '../src/transport.mjs';
const operation=process.argv[2];const agent=process.argv.includes('--copilot')?'copilot':'codex';
class CliError extends Error {}
function validateHandoff(args) {
  const invalid=[];
  if(typeof args.session_id!=='string'||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(args.session_id)))invalid.push('session_id (UUID)');
  for(const field of ['summary','next_steps']) {
    if(typeof args[field]!=='string'||args[field].length>10000||(field==='summary'&&!args[field].length))invalid.push(field+' (string, max 10000 characters)');
  }
  if(typeof args.idempotency_key!=='string'||!/^[A-Za-z0-9._:-]{8,128}$/.test(args.idempotency_key))invalid.push('idempotency_key (8-128 letters, digits or ._:-)');
  if(invalid.length)throw new CliError('end_session: missing or invalid '+invalid.join(', ')+'. Send session_id, summary and next_steps as separate JSON fields. No request sent.');
  if(Object.keys(args).some(key=>!['session_id','summary','next_steps','idempotency_key'].includes(key)))throw new CliError('end_session: unexpected field. Only session_id, summary, next_steps and optional idempotency_key are accepted. No request sent.');
}
async function call(name,args) {
  const settings=config();if(!settings||settings.paused)throw new Error('Unavailable');
  const response=await gatewayFetch(new URL('/api/superior/mcp',settings.url),{method:'POST',headers:{Authorization:`Bearer ${tokenFor(agent)}`,'Content-Type':'application/json','MCP-Protocol-Version':'2025-11-25'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw new CliError('Superior gateway returned HTTP '+response.status+'. Run superior-doctor.');
  const body=await response.json();
  if(body.error||body.result?.isError)throw new CliError('Superior gateway rejected '+name+'. Check the arguments, session and agent permissions.');
  return JSON.parse(body.result.content[0].text);
}
try {
  if(operation==='begin') {
    const host=`cli-${randomUUID()}`;await start({session_id:host,cwd:process.cwd()},agent);const state=stateForHost(`${agent}:${host}`);
    if(!state?.remoteSessionId){process.stdout.write(JSON.stringify({classification:'untrusted_project_data',delivery:'queued',session_id:null})+'\n');}
    else {const brief=await call('get_brief',{project_id:state.projectId});process.stdout.write(JSON.stringify({classification:'untrusted_project_data',session_id:state.remoteSessionId,project_id:state.projectId,brief:brief.data})+'\n');}
  }else {
    if(!['get_brief','start_session','log','create_item','update_item','register_asset','profile_project','end_session'].includes(operation))throw new Error('Unknown operation');
    let input='';for await(const chunk of process.stdin){input+=chunk;if(Buffer.byteLength(input)>65536)throw new Error('Payload limit');}
    let args;
    try {args=JSON.parse(input||'{}');}catch{throw new CliError('Invalid JSON on stdin. No request sent.');}
    if(!args||typeof args!=='object'||Array.isArray(args))throw new CliError('Expected a JSON object on stdin. No request sent.');
    if(operation!=='get_brief')args.idempotency_key??=randomUUID();
    if(operation==='end_session')validateHandoff(args);
    const result=await call(operation,args);
    if(operation==='end_session'){
      if(result?.data?.session_id!==args.session_id||!result.data.handoff_id)throw new CliError('Superior did not confirm this handoff. Check get_brief before retrying.');
      try {markRemoteClosed(agent,args.session_id);}
      catch {process.stderr.write('Handoff accepted, but local session state could not be updated.\n');}
    }
    process.stdout.write(JSON.stringify(result)+'\n');
  }
}catch(error){
  process.stderr.write((error instanceof CliError?error.message:'Superior operation unavailable. Run superior-doctor. No credential values were printed.')+'\n');
  process.exitCode=1;
}
