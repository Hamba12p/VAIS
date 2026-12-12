import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireOwner } from '@/lib/superior/auth';
import { boundedJson,GatewayError } from '@/lib/superior/http';
import { evidenceFor } from '@/lib/superior/reports';
import { draftWithAnthropic } from '@/lib/superior/anthropic';
import { adminClient } from '@/lib/superior/admin';
import { reportKinds } from '@/lib/superior/report-content';
export const maxDuration=60;
export async function POST(request:Request) {
  const {supabase,user}=await requireOwner();
  try {
    if(!process.env.ANTHROPIC_API_KEY)return NextResponse.json({error:'AI drafting is not configured. Use the editable report generated from records.'},{status:503});
    const data=z.object({project_id:z.string().uuid(),kind:z.enum([...reportKinds,'message'])}).parse(await boundedJson(request));
    const lease=await adminClient().rpc('superior_claim_job',{p_name:`draft:${user.id}:${Math.floor(Date.now()/60000)}`,p_seconds:60});if(lease.error)throw new Error();if(!lease.data)return NextResponse.json({error:'Please wait one minute before another AI draft.'},{status:429});
    const evidence=await evidenceFor(supabase,data.project_id,data.kind==='monthly'?30:7);const generated=await draftWithAnthropic(evidence,data.kind);
    const claims=evidence.items.filter(item=>item.verification_status==='claimed_done');
    const body=generated+'\n\n## Recorded verification boundary\n'+(claims.length?claims.map(item=>`- ${item.title.replaceAll('\n',' ')} [UNVERIFIED]`).join('\n'):'No completion claims awaiting verification in the selected records.')+'\n\nAI draft awaiting owner review.';
    return NextResponse.json({body},{headers:{'Cache-Control':'no-store'}});
  }catch(error){return NextResponse.json({error:error instanceof GatewayError?error.message:'AI drafting could not complete. The existing document is unchanged.'},{status:error instanceof GatewayError?error.status:503});}
}
