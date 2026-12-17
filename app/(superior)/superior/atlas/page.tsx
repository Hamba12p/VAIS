import { requireOwner } from '@/lib/superior/auth';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { WorkspaceRefresh } from '@/components/superior/workspace-refresh';
import { WorkspaceAtlas } from '@/components/superior/workspace-atlas';
import { atlasProjects } from '@/lib/superior/atlas';

async function pages<T>(label:string,load:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>,limit:number){
  const rows:T[]=[];let total=0;
  for(let from=0;from<limit;from+=200){const result=await load(from,Math.min(from+199,limit-1));if(result.error||!result.data)throw new Error(`${label} could not be loaded.`);rows.push(...result.data);total=result.count??rows.length;if(result.data.length<200||rows.length>=total)break;}
  return {rows,coverage:{label,loaded:rows.length,total,limited:rows.length<total}};
}
export default async function AtlasPage(){
  const {supabase}=await requireOwner();
  const [projects,repos,items,assets,dependencies,events]=await Promise.all([
    pages('Projects',(from,to)=>supabase.from('superior_projects').select('id,name,description,status',{count:'exact'}).order('id').range(from,to),1000),
    pages('Repositories',(from,to)=>supabase.from('superior_repos').select('id,project_id,facts',{count:'exact'}).neq('status','ignored').order('id').range(from,to),1000),
    pages('Work items',(from,to)=>supabase.from('superior_items').select('id,project_id,title,kind,status,verification_status,due_on,probability,impact,weight',{count:'exact'}).order('id').range(from,to),4000),
    pages('Assets',(from,to)=>supabase.from('superior_assets').select('project_id',{count:'exact'}).order('id').range(from,to),2000),
    pages('Dependencies',(from,to)=>supabase.from('superior_dependencies').select('project_id,depends_on,description',{count:'exact'}).order('id').range(from,to),2000),
    supabase.from('superior_events').select('id,project_id,kind,summary,created_at,provenance,actor').order('created_at',{ascending:false}).order('id').limit(100),
  ]);
  if(events.error)throw new Error('Recent activity could not be loaded.');
  return <div className="space-y-6"><WorkspaceNav/><WorkspaceRefresh snapshotAt={new Date().toISOString()}/><WorkspaceAtlas data={{projects:atlasProjects(projects.rows,repos.rows,items.rows,assets.rows),items:items.rows,dependencies:dependencies.rows,events:events.data,coverage:[projects.coverage,repos.coverage,items.coverage,assets.coverage,dependencies.coverage]}}/></div>;
}
