import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import type { Evidence } from './report-content';
import { reportBody } from './report-content';
import { localDay } from './presentation';
export async function evidenceFor(db:SupabaseClient<Database>,projectId:string,days=7):Promise<Evidence> {
  const since=new Date(Date.now()-days*86400000).toISOString();
  const [project,items,events]=await Promise.all([db.from('superior_projects').select('id,name,description,due_on,status').eq('id',projectId).single(),db.from('superior_items').select('id,title,kind,status,verification_status,description').eq('project_id',projectId).order('updated_at',{ascending:false}).limit(201),db.from('superior_events').select('id,summary,actor,provenance,created_at').eq('project_id',projectId).gte('created_at',since).order('created_at',{ascending:false}).limit(101)]);
  if(project.error||items.error||events.error)throw new Error('Report evidence unavailable.');
  return {project:project.data,items:items.data.slice(0,200),events:events.data.slice(0,100),period:`${since.slice(0,10)} to ${localDay()}`,truncated:items.data.length>200||events.data.length>100};
}
export async function fridayDrafts(db:SupabaseClient<Database>) {
  const day=localDay();if(new Date(`${day}T12:00:00Z`).getUTCDay()!==5)return 0;
  const projects=await db.from('superior_projects').select('id').eq('status','active').order('id').limit(100);if(projects.error)throw new Error('Friday projects unavailable.');
  let count=0;for(const project of projects.data) {
    const key=`friday:${day}:${project.id}`;const prior=await db.from('superior_reports').select('id').eq('generation_key',key).maybeSingle();if(prior.error)throw new Error('Friday draft lookup failed.');if(prior.data)continue;
    const evidence=await evidenceFor(db,project.id);const saved=await db.from('superior_reports').insert({project_id:project.id,kind:'client_weekly',title:`${evidence.project.name}: weekly update ${day}`,body:reportBody('client_weekly',evidence),generation_key:key});
    if(saved.error&&saved.error.code!=='23505')throw new Error('Friday draft could not be saved.');if(!saved.error)count++;
  }return count;
}
