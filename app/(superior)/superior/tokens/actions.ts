"use server";
import { createHash,randomBytes } from 'node:crypto';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/superior/auth';
import { scopes } from '@/lib/superior/agent-permissions';
import { assertNoSecrets } from '@/lib/superior/secrets';
export type TokenState={token?:string;error?:string};
export async function createAgentToken(_state:TokenState,form:FormData):Promise<TokenState> {
  const {supabase,user}=await requireOwner();
  const parsed=z.object({name:z.string().trim().min(1).max(100),actor:z.enum(['codex','copilot']),days:z.coerce.number().int().min(1).max(365),scope:z.enum(['all','selected'])}).safeParse(Object.fromEntries(form));
  const permissions=z.array(z.enum(scopes)).min(1).safeParse(form.getAll('scopes'));
  if(!parsed.success || !permissions.success) return {error:'Enter a name, agent, expiry and at least one permission.'};
  try {assertNoSecrets(parsed.data.name);}catch{return {error:'Use a descriptive name without credential values.'};}
  const selected=z.array(z.string().uuid()).max(100).safeParse(form.getAll('projects'));
  if(!selected.success || (parsed.data.scope==='selected' && !selected.data.length)) return {error:'Select a project or explicitly choose all projects.'};
  const projectIds=parsed.data.scope==='all'?null:[...new Set(selected.data)];
  if(projectIds) {const existing=await supabase.from('superior_projects').select('id').in('id',projectIds);if(existing.error || existing.data.length!==projectIds.length) return {error:'One or more projects are unavailable.'};}
  const token=`spr_${parsed.data.actor}_${randomBytes(32).toString('base64url')}`;
  const result=await supabase.from('superior_agent_tokens').insert({name:parsed.data.name,actor:parsed.data.actor,owner_uid:user.id,token_hash:createHash('sha256').update(token).digest('hex'),scopes:[...new Set(permissions.data)],project_ids:projectIds,expires_at:new Date(Date.now()+parsed.data.days*86400000).toISOString()});
  if(result.error) return {error:'The token could not be created.'};
  revalidatePath('/superior/tokens');return {token};
}
export async function revokeAgentToken(form:FormData) {
  const {supabase,user}=await requireOwner();const id=z.string().uuid().parse(form.get('id'));
  const {error}=await supabase.from('superior_agent_tokens').update({revoked_at:new Date().toISOString()}).eq('id',id).eq('owner_uid',user.id);
  if(error) throw new Error('The token could not be revoked.');revalidatePath('/superior/tokens');
}
