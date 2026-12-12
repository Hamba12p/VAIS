import { NextRequest,NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { boundedBytes,GatewayError } from '@/lib/superior/http';
import { validGithubSignature,githubEvent } from '@/lib/superior/github';
import { adminClient } from '@/lib/superior/admin';
import { redactSecrets } from '@/lib/superior/secrets';
import type { Json } from '@/lib/superior/database.types';
export async function POST(request:NextRequest) {
  try {
    const bytes=await boundedBytes(request,1048576);
    if(!validGithubSignature(bytes,request.headers.get('x-hub-signature-256'),process.env.GITHUB_WEBHOOK_SECRET))throw new GatewayError(401,'Invalid signature.');
    const delivery=request.headers.get('x-github-delivery')??'';if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(delivery))throw new GatewayError(400,'Invalid delivery identity.');
    const kind=request.headers.get('x-github-event')??'';
    if(!['push','pull_request','workflow_run','check_run'].includes(kind))return NextResponse.json({ignored:true});
    let event;try{event=githubEvent(kind,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));}catch{throw new GatewayError(400,'Invalid webhook payload.');}
    if(!event)return NextResponse.json({ignored:true});
    const saved=await adminClient().rpc('superior_github_event',{p_delivery:delivery,p_hash:createHash('sha256').update(bytes).digest('hex'),p_remote:event.remote,p_kind:event.kind,p_summary:redactSecrets(event.summary),p_data:event.data as Json});
    if(saved.error)throw new GatewayError(saved.error.code==='40001'?409:503,'Webhook could not be recorded.');
    return NextResponse.json(saved.data,{headers:{'Cache-Control':'no-store'}});
  }catch(error){return NextResponse.json({error:error instanceof GatewayError?error.message:'Webhook unavailable.'},{status:error instanceof GatewayError?error.status:503});}
}
