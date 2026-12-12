import { requireOwner } from '@/lib/superior/auth';
import { signOut } from '@/app/(superior)/superior/login/actions';
import { CommandTools } from './command-tools';
export async function WorkspaceNav() {
  const { supabase } = await requireOwner();
  const { data, error } = await supabase.from('superior_projects').select('id,name').neq('status','archived').order('updated_at',{ ascending:false }).limit(100);
  if (error) throw new Error('Workspace navigation could not be loaded.');
  return <div className="mb-8 space-y-5"><nav aria-label="Workspace" className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
    <a href="/superior" className="underline">Command centre</a><a href="/superior/projects/new" className="underline">New project</a><a href="/superior/review" className="underline">Review inbox</a><a href="/superior/tokens" className="underline">Agent access</a><a href="/superior/security" className="underline">Security</a>
    <a href="/superior/comms" className="underline">Communications</a><a href="/superior/weekly" className="underline">Weekly review</a><a href="/superior/power" className="underline">Workspace tools</a><form action={signOut} className="ml-auto"><button className="min-h-11 px-3 underline">Sign out</button></form>
  </nav><CommandTools projects={data} /></div>;
}
