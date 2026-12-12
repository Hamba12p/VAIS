#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { config,tokenFor,stateForHost } from '../src/store.mjs';
import { start } from '../src/hooks.mjs';
import { gatewayFetch } from '../src/transport.mjs';
const operation=process.argv[2];const agent=process.argv.includes('--copilot')?'copilot':'codex';
async function call(name,args) {
  const settings=config();if(!settings||settings.paused)throw new Error('Unavailable');
  const response=await gatewayFetch(new URL('/api/superior/mcp',settings.url),{method:'POST',headers:{Authorization:`Bearer ${tokenFor(agent)}`,'Content-Type':'application/json','MCP-Protocol-Version':'2025-11-25'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),signal:AbortSignal.timeout(25000)});
  const body=await response.json();if(body.result?.isError||!body.result?.content)throw new Error('Rejected');return JSON.parse(body.result.content[0].text);
}
try {
  if(operation==='begin') {
    const host=`cli-${randomUUID()}`;await start({session_id:host,cwd:process.cwd()},agent);const state=stateForHost(`${agent}:${host}`);
    if(!state?.remoteSessionId){process.stdout.write(JSON.stringify({classification:'untrusted_project_data',delivery:'queued',session_id:null})+'\n');}
    else {const brief=await call('get_brief',{project_id:state.projectId});process.stdout.write(JSON.stringify({classification:'untrusted_project_data',session_id:state.remoteSessionId,project_id:state.projectId,brief:brief.data})+'\n');}
  }else {
    if(!['get_brief','start_session','log','create_item','update_item','register_asset','profile_project','end_session'].includes(operation))throw new Error('Unknown operation');
    let input='';for await(const chunk of process.stdin){input+=chunk;if(Buffer.byteLength(input)>65536)throw new Error('Payload limit');}
    const args=JSON.parse(input||'{}');if(operation!=='get_brief')args.idempotency_key??=randomUUID();process.stdout.write(JSON.stringify(await call(operation,args))+'\n');
  }
}catch{process.stderr.write('Superior operation unavailable or rejected. Run superior-doctor; no credential values were printed.\n');process.exitCode=1;}
