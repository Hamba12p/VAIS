'use server';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { randomBytes,createHash } from 'node:crypto';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { assertNoSecrets } from '@/lib/superior/secrets';
import { evidenceFor } from '@/lib/superior/reports';
import { messageBody,messageTemplates,reportBody,reportKinds } from '@/lib/superior/report-content';
const text=(max:number)=>z.string().trim().max(max);
export async function saveClient(form:FormData) {
  const {supabase}=await requireOwner();const data=z.object({name:text(200).min(1),email:z.union([z.literal(''),z.string().email().max(320)]),phone:z.union([z.literal(''),z.string().regex(/^\+?[0-9 ()-]{7,25}$/)]),organisation:text(200)}).parse(Object.fromEntries(form));assertNoSecrets(data);
  const result=form.get('id')?await supabase.from('superior_clients').update(data).eq('id',entityId.parse(form.get('id'))):await supabase.from('superior_clients').insert(data);if(result.error)throw new Error('Client could not be saved.');revalidatePath('/superior/clients');redirect('/superior/clients');
}
export async function deleteClient(form:FormData) {const {supabase}=await requireOwner();const result=await supabase.from('superior_clients').delete().eq('id',entityId.parse(form.get('id')));if(result.error)throw new Error('Client could not be removed.');revalidatePath('/superior/clients');redirect('/superior/clients');}
export async function linkClient(form:FormData) {const {supabase}=await requireOwner();const project=entityId.parse(form.get('project_id'));const result=await supabase.from('superior_projects').update({client_id:form.get('client_id')?entityId.parse(form.get('client_id')):null}).eq('id',project);if(result.error)throw new Error('Client could not be linked.');revalidatePath(`/superior/projects/${project}/comms`);}
export async function generateMessage(form:FormData) {
  const {supabase}=await requireOwner();const project=entityId.parse(form.get('project_id'));const template=z.enum(messageTemplates).parse(form.get('template'));
  const evidence=await evidenceFor(supabase,project);const info=await supabase.from('superior_projects').select('client_id').eq('id',project).single();if(info.error)throw new Error('Client lookup failed.');
  const client=info.data.client_id?await supabase.from('superior_clients').select('name').eq('id',info.data.client_id).single():null;if(client?.error)throw new Error('Client lookup failed.');
  const result=await supabase.from('superior_messages').insert({project_id:project,client_id:info.data.client_id,direction:'draft',subject:`${evidence.project.name}: ${template.replaceAll('_',' ')}`,body:messageBody(template,evidence,client?.data?.name)}).select('id').single();if(result.error)throw new Error('Draft could not be saved.');redirect(`/superior/messages/${result.data.id}`);
}
export async function saveMessage(form:FormData) {
  const {supabase}=await requireOwner();const data=z.object({project_id:entityId,subject:text(300).min(1),body:text(30000).min(1),direction:z.enum(['incoming','outgoing','draft']),follow_up_on:z.union([z.literal(''),z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])}).parse(Object.fromEntries(form));assertNoSecrets(data);
  const payload={...data,follow_up_on:data.follow_up_on||null,awaiting_reply:form.get('awaiting_reply')==='on',client_id:form.get('client_id')?entityId.parse(form.get('client_id')):null};
  const result=form.get('id')?await supabase.from('superior_messages').update(payload).eq('id',entityId.parse(form.get('id'))).select('id').single():await supabase.from('superior_messages').insert(payload).select('id').single();if(result.error)throw new Error('Message could not be saved.');revalidatePath(`/superior/projects/${data.project_id}/comms`);redirect(`/superior/messages/${result.data.id}`);
}
export async function closeFollowup(form:FormData) {const {supabase}=await requireOwner();const result=await supabase.from('superior_messages').update({awaiting_reply:false,follow_up_on:null}).eq('id',entityId.parse(form.get('id')));if(result.error)throw new Error('Follow-up could not be closed.');revalidatePath('/superior/comms');}
export async function scopeChange(form:FormData) {
  const {supabase}=await requireOwner();const project=entityId.parse(form.get('project_id'));
  if(form.get('id')) {const result=await supabase.from('superior_items').update({scope_status:z.enum(['approved','rejected']).parse(form.get('decision')),updated_at:new Date().toISOString()}).eq('id',entityId.parse(form.get('id'))).eq('project_id',project).eq('kind','idea');if(result.error)throw new Error('Scope decision could not be saved.');}
  else {const data=z.object({title:text(300).min(1),description:text(10000),scope_cost:z.coerce.number().min(0).max(999999999999),scope_currency:z.string().regex(/^[A-Z]{3}$/),scope_days:z.coerce.number().int().min(0).max(3650)}).parse(Object.fromEntries(form));assertNoSecrets(data);const result=await supabase.from('superior_items').insert({...data,project_id:project,kind:'idea',scope_status:'proposed'});if(result.error)throw new Error('Scope change could not be saved.');}
  revalidatePath(`/superior/projects/${project}/comms`);
}
export async function generateReport(form:FormData) {
  const {supabase}=await requireOwner();const project=entityId.parse(form.get('project_id'));const kind=z.enum(reportKinds).parse(form.get('kind'));const evidence=await evidenceFor(supabase,project,kind==='monthly'?30:7);
  const result=await supabase.from('superior_reports').insert({project_id:project,kind,title:`${evidence.project.name}: ${kind.replaceAll('_',' ')}`,body:reportBody(kind,evidence)}).select('id').single();if(result.error)throw new Error('Report could not be generated.');redirect(`/superior/reports/${result.data.id}`);
}
export async function saveReport(form:FormData) {
  const {supabase}=await requireOwner();const id=entityId.parse(form.get('id'));const data=z.object({title:text(300).min(1),body:text(50000).min(1)}).parse(Object.fromEntries(form));assertNoSecrets(data);
  const result=await supabase.from('superior_reports').update({...data,approved_at:null}).eq('id',id);if(result.error)throw new Error('Report could not be saved.');revalidatePath(`/superior/reports/${id}`);
}
export async function approveReport(form:FormData) {const {supabase}=await requireOwner();const id=entityId.parse(form.get('id'));const result=await supabase.from('superior_reports').update({approved_at:new Date().toISOString()}).eq('id',id);if(result.error)throw new Error('Report could not be approved.');revalidatePath(`/superior/reports/${id}`);}
export async function shareReport(_state:{url?:string;error?:string},form:FormData):Promise<{url?:string;error?:string}> {
  const {supabase}=await requireOwner();try {
    const id=entityId.parse(form.get('id'));const days=z.coerce.number().int().min(1).max(30).parse(form.get('days'));const token=randomBytes(32).toString('base64url');
    const result=await supabase.from('superior_report_shares').insert({report_id:id,token_hash:createHash('sha256').update(token).digest('hex'),title:'',body:'',kind:'',expires_at:new Date(Date.now()+days*86400000).toISOString()});if(result.error)throw new Error('Approve the report before sharing.');
    revalidatePath(`/superior/reports/${id}`);return {url:`/superior/share/${token}`};
  }catch{return {error:'The share could not be created. Approve the current report and choose an expiry within 30 days.'};}
}
export async function revokeShare(form:FormData) {const {supabase}=await requireOwner();const result=await supabase.from('superior_report_shares').update({revoked_at:new Date().toISOString()}).eq('id',entityId.parse(form.get('id'))).select('report_id').single();if(result.error)throw new Error('Share could not be revoked.');revalidatePath(`/superior/reports/${result.data.report_id}`);}
