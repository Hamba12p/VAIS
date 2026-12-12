'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { randomBytes,createHash } from 'node:crypto';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { assertNoSecrets } from '@/lib/superior/secrets';
import { projectTemplates } from '@/lib/superior/power';
export async function saveFinance(form:FormData) {
  const {supabase}=await requireOwner();const data=z.object({project_id:entityId,kind:z.enum(['invoice','milestone','payment','expense']),description:z.string().trim().min(1).max(1000),amount:z.coerce.number().min(0).max(999999999999),currency:z.string().toUpperCase().regex(/^[A-Z]{3}$/),due_on:z.union([z.literal(''),z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])}).parse(Object.fromEntries(form));assertNoSecrets(data);
  const result=await supabase.from('superior_finance').insert({...data,due_on:data.due_on||null,invoice_id:form.get('invoice_id')?entityId.parse(form.get('invoice_id')):null,paid_at:data.kind==='payment'?new Date().toISOString():null});if(result.error)throw new Error('Finance entry could not be saved. Linked payments must match invoice currency and project.');revalidatePath(`/superior/projects/${data.project_id}/operations`);
}
export async function deleteFinance(form:FormData) {const {supabase}=await requireOwner();const result=await supabase.from('superior_finance').delete().eq('id',entityId.parse(form.get('id'))).select('project_id').single();if(result.error)throw new Error('Finance entry could not be removed.');revalidatePath(`/superior/projects/${result.data.project_id}/operations`);}
export async function startTimer(form:FormData) {const {supabase}=await requireOwner();const project=entityId.parse(form.get('project_id'));const description=z.string().trim().min(1).max(1000).parse(form.get('description'));assertNoSecrets(description);const result=await supabase.from('superior_time_entries').insert({project_id:project,description});if(result.error)throw new Error('Stop the running timer before starting another.');revalidatePath(`/superior/projects/${project}/operations`);}
export async function stopTimer(form:FormData) {const {supabase}=await requireOwner();const result=await supabase.from('superior_time_entries').update({ended_at:new Date().toISOString()}).eq('id',entityId.parse(form.get('id'))).is('ended_at',null).select('project_id').single();if(result.error)throw new Error('Running timer could not be stopped.');revalidatePath(`/superior/projects/${result.data.project_id}/operations`);revalidatePath('/superior/weekly');}
export async function manualTime(form:FormData) {
  const {supabase}=await requireOwner();const data=z.object({project_id:entityId,description:z.string().trim().min(1).max(1000),started_at:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),ended_at:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)}).parse(Object.fromEntries(form));assertNoSecrets(data);
  const start=new Date(data.started_at+':00+03:00');const end=new Date(data.ended_at+':00+03:00');if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<start||end.getTime()>Date.now()+60000)throw new Error('Use valid past times with the end after the start.');
  const result=await supabase.from('superior_time_entries').insert({...data,started_at:start.toISOString(),ended_at:end.toISOString()});if(result.error)throw new Error('Time entry could not be saved.');revalidatePath(`/superior/projects/${data.project_id}/operations`);
}
export async function saveDependency(form:FormData) {const {supabase}=await requireOwner();const project=entityId.parse(form.get('project_id'));const result=form.get('remove')?await supabase.from('superior_dependencies').delete().eq('id',entityId.parse(form.get('remove'))).eq('project_id',project):await supabase.from('superior_dependencies').insert({project_id:project,depends_on:entityId.parse(form.get('depends_on')),description:z.string().max(1000).parse(form.get('description'))});if(result.error)throw new Error('Dependency could not be saved. Self-dependencies, duplicates and cycles are not allowed.');revalidatePath(`/superior/projects/${project}/operations`);}
export async function fromTemplate(form:FormData) {
  const {supabase}=await requireOwner();const kind=z.enum(['government_platform','fintech','ai_product']).parse(form.get('template'));const name=z.string().trim().min(1).max(200).parse(form.get('name'));assertNoSecrets(name);
  const project=await supabase.from('superior_projects').insert({name,description:`Project created from the ${kind.replaceAll('_',' ')} checklist. Review and adapt the tasks before delivery.`,status:'draft'}).select('id').single();if(project.error)throw new Error('Project could not be created.');
  const items=await supabase.from('superior_items').insert(projectTemplates[kind].map(title=>({project_id:project.data.id,title,kind:'task' as const})));if(items.error){await supabase.from('superior_projects').delete().eq('id',project.data.id);throw new Error('Template tasks could not be created.');}revalidatePath('/superior');redirect(`/superior/projects/${project.data.id}`);
}
export async function calendarToken(_state:{url?:string;error?:string},form:FormData):Promise<{url?:string;error?:string}> {
  const {supabase}=await requireOwner();try{const days=z.coerce.number().int().min(1).max(365).parse(form.get('days'));const token=randomBytes(32).toString('base64url');const result=await supabase.from('superior_calendar_tokens').insert({token_hash:createHash('sha256').update(token).digest('hex'),expires_at:new Date(Date.now()+days*86400000).toISOString()});if(result.error)throw new Error();revalidatePath('/superior/power');return {url:`/api/superior/calendar?token=${token}`};}catch{return {error:'Calendar link could not be created.'};}
}
export async function revokeCalendar(form:FormData) {const {supabase}=await requireOwner();const result=await supabase.from('superior_calendar_tokens').update({revoked_at:new Date().toISOString()}).eq('id',entityId.parse(form.get('id')));if(result.error)throw new Error('Calendar link could not be revoked.');revalidatePath('/superior/power');}
