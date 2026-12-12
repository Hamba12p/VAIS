'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { assertNoSecrets } from '@/lib/superior/secrets';
export async function reviewRepo(form:FormData) {
  const {supabase}=await requireOwner();const result=await supabase.rpc('superior_review_repo',{p_repo:entityId.parse(form.get('repo_id')),p_action:z.enum(['adopt','ignore','merge']).parse(form.get('action')),p_target:form.get('target')?entityId.parse(form.get('target')):null});
  if(result.error)throw new Error('Repository review failed. Merge only a single-repository draft into an existing project.');revalidatePath('/superior','layout');
}
export async function reviewEvent(form:FormData) {
  const {supabase}=await requireOwner();const id=entityId.parse(form.get('id'));
  if(form.get('decision')==='apply_profile') {
    const event=await supabase.from('superior_events').select('kind,project_id,data').eq('id',id).is('reviewed_at',null).single();
    if(event.error||event.data.kind!=='profile.proposed'||!event.data.project_id)throw new Error('Profile proposal unavailable.');
    const profile=z.object({name:z.string().trim().min(1).max(200).optional(),description:z.string().max(10000).optional()}).parse(event.data.data);assertNoSecrets(profile);
    if(!Object.keys(profile).length)throw new Error('The proposal has no profile changes.');
    const applied=await supabase.from('superior_projects').update({...profile,updated_at:new Date().toISOString()}).eq('id',event.data.project_id);if(applied.error)throw new Error('Profile proposal could not be applied.');revalidatePath(`/superior/projects/${event.data.project_id}`);
  }
  const result=await supabase.from('superior_events').update({reviewed_at:new Date().toISOString()}).eq('id',id);if(result.error)throw new Error('Review could not be recorded.');revalidatePath('/superior/review');
}
export async function adoptionRule(form:FormData) {
  const {supabase}=await requireOwner();
  const result=form.get('remove')?await supabase.from('superior_adoption_rules').delete().eq('id',entityId.parse(form.get('remove'))):await supabase.from('superior_adoption_rules').upsert({github_owner:z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,38}$/).parse(form.get('github_owner'))},{onConflict:'github_owner'});
  if(result.error)throw new Error('Adoption rule could not be saved.');revalidatePath('/superior/review');
}
export async function bindCi(form:FormData) {
  const {supabase}=await requireOwner();const data=z.object({item_id:entityId,repo_id:entityId,head_sha:z.string().toLowerCase().regex(/^[a-f0-9]{40,64}$/),check_name:z.string().trim().min(1).max(300)}).parse(Object.fromEntries(form));assertNoSecrets(data);
  const [item,repo]=await Promise.all([supabase.from('superior_items').select('project_id,updated_at').eq('id',data.item_id).single(),supabase.from('superior_repos').select('project_id').eq('id',data.repo_id).single()]);
  if(item.error||repo.error||item.data.project_id!==repo.data.project_id)throw new Error('Select a repository from this item’s project.');
  const result=await supabase.from('superior_ci_links').upsert({...data,item_updated_at:item.data.updated_at},{onConflict:'item_id'});if(result.error)throw new Error('CI binding could not be saved.');revalidatePath(`/superior/items/${data.item_id}`);
}
