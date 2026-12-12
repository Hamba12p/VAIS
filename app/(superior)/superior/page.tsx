import { requireOwner } from "@/lib/superior/auth";
import { Panel, buttonClass } from "@/components/superior/ui";
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { HealthRing, ActivityStrip } from '@/components/superior/charts';
import { completion, localDay } from '@/lib/superior/presentation';
import { pageNumber } from '@/lib/superior/forms';
import { health,type HealthInput } from '@/lib/superior/health';
import { AgentsNow } from '@/components/superior/agents-now';

export default async function Superior({ searchParams }: { searchParams:Promise<{page?:string}> }) {
  const { supabase } = await requireOwner();
  const page = pageNumber((await searchParams).page);
  const [portfolio,today,activity,agents] = await Promise.all([
    supabase.from('superior_project_overview').select('*',{count:'exact'}).order('updated_at',{ascending:false}).range((page-1)*24,page*24-1),
    supabase.from('superior_items').select('id,title,kind,due_on').neq('status','done').lte('due_on',localDay()).order('due_on').limit(20),
    supabase.rpc('superior_activity'),
    supabase.from('superior_sessions').select('id,project_id,actor,branch,last_seen_at').eq('status','active').gt('last_seen_at',new Date(Date.now()-1800000).toISOString()).order('last_seen_at',{ascending:false}).limit(30),
  ]);
  if (portfolio.error || today.error || activity.error || agents.error) throw new Error('The workspace data could not be loaded.');
  const healthRows=portfolio.data.length ? await supabase.rpc('superior_health_batch',{p_projects:portfolio.data.map(p=>p.id)}) : {data:[],error:null};
  if(healthRows.error) throw new Error('Project health could not be loaded.');
  const scores=new Map((healthRows.data??[]).map(row=>[row.id,health(row.data as unknown as HealthInput).score]));
  return <div className="space-y-8"><WorkspaceNav />
    <AgentsNow initial={agents.data}/>
    <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="mb-2 text-sm text-[var(--s-muted)]">{localDay()} · {portfolio.count ?? 0} projects</p><h1 className="text-4xl">Command centre</h1></div><a href="/superior/projects/new" className={buttonClass}>New project</a></div>
    <div className="grid gap-6 lg:grid-cols-2"><Panel title="Today and overdue">{today.data.length ? <ul className="divide-y divide-[var(--s-border)]">{today.data.map(item => <li key={item.id} className="py-3"><a href={`/superior/items/${item.id}`} className="block underline">{item.title}</a><span className="text-xs text-[var(--s-muted)]">{item.kind} · Due {item.due_on}</span></li>)}</ul> : <p className="text-[var(--s-muted)]">No open items due today or earlier.</p>}</Panel><Panel title="Twelve-week activity"><ActivityStrip rows={activity.data} /></Panel></div>
    <section aria-labelledby="portfolio-heading"><h2 id="portfolio-heading" className="mb-5 text-2xl">Portfolio</h2>
      {portfolio.data.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{portfolio.data.map(project => <a key={project.id} href={`/superior/projects/${project.id}`} className="flex items-center gap-5 rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-5 hover:border-[var(--s-accent)]"><HealthRing score={scores.get(project.id)??null} /><div className="min-w-0"><h3 className="break-words text-lg">{project.name}</h3><p className="text-sm text-[var(--s-muted)]">{project.status} · {project.item_count} items</p><p className="mt-1 text-xs text-[var(--s-muted)]">{completion(project.verified_weight,project.total_weight)}% verified · Health {scores.get(project.id)??'not scored'}</p></div></a>)}</div> : <Panel><p>No projects on this page. <a href="/superior/projects/new" className="underline">Add a project</a> to start tracking work.</p></Panel>}
      <nav aria-label="Portfolio pages" className="mt-6 flex gap-5">{page>1 && <a className="underline" href={`/superior?page=${page-1}`}>Previous</a>}{(portfolio.count??0)>page*24 && <a className="underline" href={`/superior?page=${page+1}`}>Next</a>}</nav>
    </section>
  </div>;
}
