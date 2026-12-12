import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { ItemForm } from '@/components/superior/domain-forms';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel, buttonClass } from '@/components/superior/ui';
import { deleteItem, verifyItem } from '../../actions';
import { CiBinding } from '@/components/superior/ci-binding';
export default async function ItemPage({ params }: { params:Promise<{id:string}> }) {
  const { supabase } = await requireOwner(); const { id } = await params;
  if (!entityId.safeParse(id).success) notFound();
  const { data, error } = await supabase.from('superior_items').select('*').eq('id',id).maybeSingle();
  if (error) throw new Error('The item could not be loaded.'); if (!data) notFound();
  return <div className="max-w-3xl space-y-6"><WorkspaceNav /><a href={`/superior/projects/${data.project_id}`} className="underline">Back to project</a><h1 className="break-words text-3xl">{data.title}</h1><p className="text-sm text-[var(--s-muted)]">Verification: {data.verification_status.replaceAll('_',' ')}</p><Panel><ItemForm projectId={data.project_id} item={data} /></Panel>
    {data.verification_evidence&&<Panel title="Verification evidence"><p>{data.verification_evidence}</p></Panel>}
    <CiBinding itemId={id} projectId={data.project_id}/>
    <div className="flex flex-wrap gap-4">{data.verification_status !== 'verified' && <form action={verifyItem}><input type="hidden" name="id" value={id} /><button className={buttonClass}>Approve as verified</button></form>}
    <details className="rounded-lg border border-[var(--s-border)] p-3"><summary>Delete this item</summary><form action={deleteItem} className="mt-4"><input type="hidden" name="id" value={id} /><button className={buttonClass}>Confirm deletion</button></form></details></div>
  </div>;
}
