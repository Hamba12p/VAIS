#!/usr/bin/env node
import readline from 'node:readline';
import { config,tokenFor } from '../src/store.mjs';
import { gatewayFetch } from '../src/transport.mjs';
const agent=process.argv.includes('--copilot')?'copilot':'codex';let version='2025-11-25';
const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of input) {
  let request;
  try {
    if(Buffer.byteLength(line)>65536)throw new Error('Payload limit');request=JSON.parse(line);const settings=config();if(!settings||settings.paused)throw new Error('Telemetry paused or unconfigured');
    if(request.method==='initialize')version=request.params?.protocolVersion??version;
    const modern=request.params?._meta?.['io.modelcontextprotocol/protocolVersion'];
    const headers={Authorization:`Bearer ${tokenFor(agent)}`,'Content-Type':'application/json','MCP-Protocol-Version':modern??version};
    if(modern){headers['Mcp-Method']=request.method;if(request.method==='tools/call')headers['Mcp-Name']=request.params?.name;}
    const response=await gatewayFetch(new URL('/api/superior/mcp',settings.url),{method:'POST',headers,body:line,redirect:'error',signal:AbortSignal.timeout(25000)});
    if(response.status===202||response.status===204)continue;
    const body=await response.json();if(body.jsonrpc==='2.0'){process.stdout.write(JSON.stringify(body)+'\n');}else if(request.id!==undefined){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,error:{code:-32000,message:'Superior gateway rejected the request.'}})+'\n');}
  }catch{if(request?.id!==undefined)process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,error:{code:-32603,message:'Superior connection unavailable. Check superior-doctor.'}})+'\n');}
}
