"use server";
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { assertNoSecrets } from '@/lib/superior/secrets';
import { checkUrl } from '@/lib/superior/uptime';
const input=z.object({
  project_id:z.string().uuid(),name:z.string().trim().min(1).max(200),kind:z.enum(['repo','domain','deploy','database','ssl','api','storage','service']),
  environment:z.string().trim().min(1).max(80),url:z.union([z.literal(''),z.string().url().max(2048)]),
  renews_on:z.union([z.literal(''),z.string().date()]),monthly_cost:z.coerce.number().min(0).max(999999999999),currency:z.string().toUpperCase().regex(/^[A-Z]{3}$/),
  env_names:z.string().max(10000),runbook:z.string().max(20000),expected_status:z.coerce.number().int().min(100).max(599),
});
export async function saveAsset(form:FormData) {
  const {supabase}=await requireOwner();const value=input.parse(Object.fromEntries(form));assertNoSecrets(value);
  const names=[...new Set(value.env_names.split(/[\s,]+/).filter(Boolean))];
  if(names.some(name=>!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) || names.length>100) throw new Error('Enter environment variable names only.');
  if(value.url && !['https:','http:','ssh:','git:'].includes(new URL(value.url).protocol)) throw new Error('Unsupported asset URL protocol.');
  const check_enabled=form.get('check_enabled')==='on';
  if(check_enabled) checkUrl(value.url);
  const payload={...value,url:value.url||null,renews_on:value.renews_on||null,env_names:names,check_enabled};
  const id=form.get('id') ? entityId.parse(form.get('id')) : null;
  const result=id ? await supabase.from('superior_assets').update(payload).eq('id',id).eq('project_id',value.project_id).select('id').single() : await supabase.from('superior_assets').insert(payload);
  if(result.error) throw new Error('The asset could not be saved.');
  revalidatePath(`/superior/projects/${value.project_id}/assets`);redirect(`/superior/projects/${value.project_id}/assets`);
}
export async function deleteAsset(form:FormData) {
  const {supabase}=await requireOwner();const id=entityId.parse(form.get('id'));
  const {data,error}=await supabase.from('superior_assets').delete().eq('id',id).select('project_id').single();
  if(error) throw new Error('The asset could not be deleted.');
  revalidatePath(`/superior/projects/${data.project_id}/assets`);
}
