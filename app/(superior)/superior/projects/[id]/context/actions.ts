'use server';
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { repositoryContext,contextObservedAt } from '@/lib/superior/context';
import { assertNoSecrets } from '@/lib/superior/secrets';

export async function acceptContextCandidate(form:FormData){
  const {supabase}=await requireOwner();
  const repoId=entityId.parse(form.get('repo_id'));
  const index=Number(form.get('candidate'));if(!Number.isInteger(index)||index<0||index>=40)throw new Error('Invalid source candidate.');
  const repo=await supabase.from('superior_repos').select('id,project_id,status,facts').eq('id',repoId).single();
  if(repo.error||!repo.data.project_id||repo.data.status==='ignored')throw new Error('Repository context is unavailable.');
  const context=repositoryContext(repo.data.facts);const candidate=context?.candidates[index];
  if(!context||!candidate||form.get('digest')!==context.digest)throw new Error('Source context changed. Refresh before accepting this candidate.');
  const hash=createHash('sha256').update(`${repoId}\n${candidate.source}\n${candidate.text}`).digest('hex');
  const id=`${hash.slice(0,8)}-${hash.slice(8,12)}-5${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;
  const record={id,project_id:repo.data.project_id,title:candidate.text,kind:'task' as const,status:'backlog' as const,verification_status:'open' as const,description:`Owner accepted a documented work candidate.\nSource: ${candidate.source}:${candidate.line}\nContext digest: ${context.digest}\nObserved: ${contextObservedAt(repo.data.facts)??'unknown'}\nThe source checkbox does not establish current completion or runtime behaviour.`};
  assertNoSecrets(record);
  const result=await supabase.from('superior_items').upsert(record,{onConflict:'id',ignoreDuplicates:true});
  if(result.error)throw new Error('The candidate could not be added.');
  revalidatePath('/superior');revalidatePath('/superior/atlas');revalidatePath(`/superior/projects/${repo.data.project_id}`);
  redirect(`/superior/items/${id}`);
}
