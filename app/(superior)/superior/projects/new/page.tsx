import { requireOwner } from '@/lib/superior/auth';
import { ProjectForm } from '@/components/superior/domain-forms';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel } from '@/components/superior/ui';
export default async function NewProject() {
  await requireOwner();
  return <div className="max-w-3xl"><WorkspaceNav /><h1 className="mb-8 text-3xl">New project</h1><Panel><ProjectForm /></Panel></div>;
}
