"use server";
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { projectInput, itemInput, entityId, itemStatus } from '@/lib/superior/forms';
import { assertNoSecrets } from '@/lib/superior/secrets';

export async function saveProject(form: FormData) {
  const { supabase } = await requireOwner();
  const record = projectInput.parse(Object.fromEntries(form));
  assertNoSecrets(record);
  const id = form.get('id') ? entityId.parse(form.get('id')) : null;
  const result = id
    ? await supabase.from('superior_projects').update({ ...record, updated_at: new Date().toISOString() }).eq('id', id).select('id').single()
    : await supabase.from('superior_projects').insert(record).select('id').single();
  if (result.error) throw new Error('The project could not be saved.');
  revalidatePath('/superior');
  redirect(`/superior/projects/${result.data.id}`);
}
export async function deleteProject(form: FormData) {
  const { supabase } = await requireOwner();
  const id = entityId.parse(form.get('id'));
  if (form.get('confirm') !== 'delete') throw new Error('Confirm project deletion.');
  const { error } = await supabase.from('superior_projects').delete().eq('id', id);
  if (error) throw new Error('The project could not be deleted.');
  revalidatePath('/superior'); redirect('/superior');
}
export async function saveItem(form: FormData) {
  const { supabase } = await requireOwner();
  const record = itemInput.parse(Object.fromEntries(form));
  assertNoSecrets(record);
  const id = form.get('id') ? entityId.parse(form.get('id')) : null;
  const verification_status = record.status === 'done' ? 'claimed_done' as const : 'open' as const;
  const payload = { ...record, verification_status, verified_at: null, verification_evidence: null, updated_at: new Date().toISOString() };
  const { error } = id
    ? await supabase.from('superior_items').update(payload).eq('id', id).eq('project_id', record.project_id).select('id').single()
    : await supabase.from('superior_items').insert(payload);
  if (error) throw new Error('The item could not be saved.');
  revalidatePath('/superior'); revalidatePath(`/superior/projects/${record.project_id}`);
  redirect(`/superior/projects/${record.project_id}`);
}
export async function moveItem(form: FormData) {
  const { supabase } = await requireOwner();
  const id = entityId.parse(form.get('id'));
  const status = itemStatus.parse(form.get('status'));
  const current = await supabase.from('superior_items').select('status').eq('id',id).single();
  if (current.error) throw new Error('The item could not be loaded.');
  if (current.data.status === status) return;
  const { data, error } = await supabase.from('superior_items').update({ status, verification_status: status === 'done' ? 'claimed_done' : 'open', verified_at: null, verification_evidence: null, updated_at: new Date().toISOString() }).eq('id', id).select('project_id').single();
  if (error) throw new Error('The item could not be moved.');
  revalidatePath('/superior'); revalidatePath(`/superior/projects/${data.project_id}`);
}
export async function verifyItem(form: FormData) {
  const { supabase } = await requireOwner();
  const id = entityId.parse(form.get('id'));
  const { data, error } = await supabase.from('superior_items').update({ status: 'done', verification_status: 'verified', verified_at: new Date().toISOString(), verification_evidence: 'Approved by the owner', updated_at: new Date().toISOString() }).eq('id', id).select('project_id').single();
  if (error) throw new Error('The item could not be verified.');
  revalidatePath('/superior'); revalidatePath('/superior/review'); revalidatePath(`/superior/projects/${data.project_id}`); revalidatePath(`/superior/items/${id}`);
}
export async function deleteItem(form: FormData) {
  const { supabase } = await requireOwner();
  const id = entityId.parse(form.get('id'));
  const { data, error } = await supabase.from('superior_items').delete().eq('id', id).select('project_id').single();
  if (error) throw new Error('The item could not be deleted.');
  revalidatePath('/superior'); redirect(`/superior/projects/${data.project_id}`);
}
