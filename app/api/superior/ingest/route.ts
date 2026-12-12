import { NextRequest,NextResponse } from 'next/server';
import { authenticateAgent,callAgentTool } from '@/lib/superior/gateway';
import { boundedJson,allowedOrigin,GatewayError } from '@/lib/superior/http';
export async function POST(request:NextRequest) {
  try {
    if(!allowedOrigin(request.headers.get('origin'))) throw new GatewayError(403,'Origin denied.');
    const token=await authenticateAgent(request.headers.get('authorization'));
    const body=await boundedJson(request) as {tool?:unknown;arguments?:unknown;source?:unknown};
    if(!body || typeof body.tool!=='string') throw new GatewayError(400,'A tool and arguments are required.');
    if(body.source==='sentinel'&&!['log','end_session'].includes(body.tool))throw new GatewayError(400,'Unsupported recovery operation.');
    return NextResponse.json(await callAgentTool(token,body.tool,body.arguments??{},body.source==='sentinel'?'inferred':'hook_captured'),{headers:{'Cache-Control':'no-store'}});
  } catch(error) {return NextResponse.json({error:error instanceof GatewayError?error.message:'Ingest unavailable.'},{status:error instanceof GatewayError?error.status:503,headers:{'Cache-Control':'no-store',...(error instanceof GatewayError && error.status===429?{'Retry-After':'60'}:{})}});}
}
