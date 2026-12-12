import { requireOwner } from '@/lib/superior/auth';
import { signOut } from '@/app/(superior)/superior/login/actions';
import { CommandTools } from './command-tools';
import { WorkspaceLinks } from './workspace-links';
export async function WorkspaceNav() {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.from('superior_projects').select('id,name').neq('status','archived').order('updated_at',{ ascending:false }).limit(100);
  if (error) throw new Error('Workspace navigation could not be loaded.');
  return <div className="s-workspace-nav mb-8 space-y-4 no-print"><div className="flex flex-wrap items-start gap-3"><WorkspaceLinks /><form action={signOut}><button className="s-button-secondary">Sign out</button></form></div><CommandTools projects={data} /></div>;
}
