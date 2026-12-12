import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { ProjectForm } from '@/components/superior/domain-forms';
import { Panel, buttonClass } from '@/components/superior/ui';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { deleteProject } from '../../../actions';
export default async function ProjectSettings({ params }: { params:Promise<{id:string}> }) {
  const { supabase } = await requireOwner(); const { id } = await params;
  if (!entityId.safeParse(id).success) notFound();
  const { data, error } = await supabase.from('superior_projects').select('*').eq('id',id).maybeSingle();
  if (error) throw new Error('The project could not be loaded.'); if (!data) notFound();
  return <div className="max-w-3xl space-y-6"><WorkspaceNav /><a href={`/superior/projects/${id}`} className="underline">Back to project</a><h1 className="text-3xl">Project settings</h1><Panel><ProjectForm project={data} /></Panel><Panel title="Delete project"><p className="mb-4">This deletes the project and its items, assets, time and financial records. Activity history retains a record of the deletion.</p><form action={deleteProject} className="space-y-4"><input type="hidden" name="id" value={id} /><label className="flex items-center gap-3"><input type="checkbox" name="confirm" value="delete" required />I want to permanently delete this project.</label><button className={buttonClass}>Delete project</button></form></Panel></div>;
}
