import { NextRequest,NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { authenticateAgent,callAgentTool } from '@/lib/superior/gateway';
import { adminClient } from '@/lib/superior/admin';
import { boundedJson,allowedOrigin,GatewayError } from '@/lib/superior/http';
import { discoveryInput,detectedAssets } from '@/lib/superior/discovery';
import { assertNoSecrets,redactValue } from '@/lib/superior/secrets';
import { normaliseRemote,repoFingerprint,canonicalJson } from '@/lib/superior/repo';
import type { Json } from '@/lib/superior/database.types';
export async function POST(request:NextRequest) {
  try {
    if(!allowedOrigin(request.headers.get('origin'))) throw new GatewayError(403,'Origin denied.');
    const token=await authenticateAgent(request.headers.get('authorization'));
    const body=await boundedJson(request);try{assertNoSecrets(body);}catch{throw new GatewayError(400,'Credential-like content rejected.');}
    const parsed=discoveryInput.safeParse(body);if(!parsed.success) throw new GatewayError(400,'Invalid discovery facts.');
    const data=parsed.data;const start={...data.repo,root_commit_sha:data.repo.root_commit_sha?.toLowerCase()??null,remote:normaliseRemote(data.repo.remote),branch:data.branch,idempotency_key:data.idempotency_key,fingerprint:repoFingerprint(data.repo.root_commit_sha,data.repo.remote,data.repo.local_path_hash)};
    const hash=(value:unknown)=>createHash('sha256').update(canonicalJson(value)).digest('hex');
    const registered=await adminClient().rpc('superior_discover',{p_token:token.id,p_start:start as Json,p_facts:data.facts as Json,p_assets:detectedAssets(data.facts) as Json,p_host:data.host_session_id,p_key:data.idempotency_key,p_hash:hash(data),p_start_hash:hash({tool:'start_session',payload:start}),p_presence:data.presence??false});
    if(registered.error) throw new GatewayError(registered.error.code==='42501'?403:registered.error.code==='40001'?409:503,'Repository registration could not complete.');
    const result=registered.data as Record<string,Json>;
    const brief=token.scopes.includes('brief:read') ? await callAgentTool(token,'get_brief',{project_id:result.project_id}) : null;
    return NextResponse.json({classification:'untrusted_project_data',data:redactValue(result),brief},{headers:{'Cache-Control':'private, no-store'}});
  } catch(error) {return NextResponse.json({error:error instanceof GatewayError?error.message:'Discovery unavailable.'},{status:error instanceof GatewayError?error.status:503,headers:{'Cache-Control':'no-store'}});}
}
