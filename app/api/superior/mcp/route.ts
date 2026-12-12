import { NextRequest,NextResponse } from 'next/server';
import { authenticateAgent,callAgentTool } from '@/lib/superior/gateway';
import { boundedJson,allowedOrigin,GatewayError } from '@/lib/superior/http';
import { validateRpc,ProtocolError,versions } from '@/lib/superior/mcp-protocol';
import { toolDefinitions,serverInstructions,gatewaySchemas } from '@/lib/superior/gateway-schema';
import { assertNoSecrets } from '@/lib/superior/secrets';
const info={name:'Superior',version:'1.0.0'};
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
export async function POST(request:NextRequest) {
  let id:string|number|undefined;
  try {
    if(!allowedOrigin(request.headers.get('origin'))) throw new GatewayError(403,'Origin denied.');
    const token=await authenticateAgent(request.headers.get('authorization'));
    const accept=request.headers.get('accept')??'';
    if(!accept.includes('application/json') && !accept.includes('*/*')) throw new GatewayError(406,'Accept application/json and text/event-stream.');
    let body:unknown;
    try {body=await boundedJson(request);} catch(error) {if(error instanceof GatewayError && error.status===400) throw new ProtocolError(-32700,'Parse error.');throw error;}
    try {assertNoSecrets(body);}catch{throw new ProtocolError(-32602,'Credential-like content or excessive nesting rejected.');}
    if(body && typeof body==='object' && !Array.isArray(body)) {
      const candidate=(body as {id?:unknown}).id;
      if((typeof candidate==='string' && candidate.length<=128) || (typeof candidate==='number' && Number.isSafeInteger(candidate))) id=candidate;
    }
    const protocol=validateRpc(body,request.headers);const rpc=protocol.request;id=rpc.id;
    if(id===undefined) {
      if(!protocol.modern && ['notifications/initialized','notifications/cancelled'].includes(rpc.method)) return new NextResponse(null,{status:202,headers});
      throw new ProtocolError(-32600,'Unsupported notification.');
    }
    const reply=(result:Record<string,unknown>)=>NextResponse.json({jsonrpc:'2.0',id,result:protocol.modern?{resultType:'complete',...result}:result},{headers});
    if(rpc.method==='initialize') {
      const client=rpc.params?.clientInfo as Record<string,unknown>|undefined;
      if(typeof rpc.params?.protocolVersion!=='string' || !client || typeof client.name!=='string' || typeof client.version!=='string' || !rpc.params.capabilities || typeof rpc.params.capabilities!=='object') throw new ProtocolError(-32602,'Initialization metadata is required.');
      const requested=rpc.params?.protocolVersion;
      const chosen=typeof requested==='string' && versions.slice(1).includes(requested as never)?requested:'2025-11-25';
      return reply({protocolVersion:chosen,capabilities:{tools:{listChanged:false}},serverInfo:info,instructions:serverInstructions});
    }
    if(rpc.method==='server/discover') return reply({supportedVersions:versions,capabilities:{tools:{listChanged:false}},_meta:{'io.modelcontextprotocol/serverInfo':info},instructions:serverInstructions});
    if(rpc.method==='ping') return reply({});
    if(rpc.method==='tools/list') return reply({tools:toolDefinitions(token.scopes)});
    if(rpc.method==='tools/call') {
      if(typeof rpc.params?.name!=='string') throw new ProtocolError(-32602,'Tool name is required.');
      if(!Object.hasOwn(gatewaySchemas,rpc.params.name)) throw new ProtocolError(-32602,'Unknown tool.');
      try {const result=await callAgentTool(token,rpc.params.name,rpc.params.arguments??{});return reply({content:[{type:'text',text:JSON.stringify(result)}],isError:false});}
      catch(error) {if(error instanceof GatewayError) return reply({content:[{type:'text',text:error.message}],isError:true});throw error;}
    }
    throw new ProtocolError(-32601,'Method not found.',undefined,protocol.modern?404:200);
  } catch(error) {
    if(error instanceof ProtocolError) return NextResponse.json({jsonrpc:'2.0',...(id===undefined?{}:{id}),error:{code:error.rpcCode,message:error.message,...(error.data?{data:error.data}:{})}},{status:error.status,headers});
    const status=error instanceof GatewayError?error.status:503;
    return NextResponse.json({error:error instanceof GatewayError?error.message:'Agent gateway unavailable.'},{status,headers:{...headers,...(status===429?{'Retry-After':'60'}:{}),...(status===401?{'WWW-Authenticate':'Bearer realm="Superior"'}:{})}});
  }
}
export async function GET(request:NextRequest) {
  if(!allowedOrigin(request.headers.get('origin'))) return NextResponse.json({error:'Origin denied.'},{status:403,headers});
  return new NextResponse(null,{status:405,headers:{...headers,Allow:'POST'}});
}
export const DELETE=GET;
