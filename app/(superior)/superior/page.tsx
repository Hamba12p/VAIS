import { requireOwner } from "@/lib/superior/auth";
import { Panel, buttonClass } from "@/components/superior/ui";
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { HealthRing, ActivityStrip } from '@/components/superior/charts';
import { completion, localDay } from '@/lib/superior/presentation';
import { pageNumber } from '@/lib/superior/forms';
import { health,type HealthInput } from '@/lib/superior/health';
import { AgentsNow } from '@/components/superior/agents-now';
import { InsightTabs } from '@/components/superior/insight-tabs';
import { WorkspaceRefresh } from '@/components/superior/workspace-refresh';
import { projectInsights } from '@/lib/superior/workspace-insights';

export default async function Superior({ searchParams }: { searchParams:Promise<{page?:string}> }) {
  const { supabase } = await requireOwner();
  const page = pageNumber((await searchParams).page);
  const [portfolio,today,activity,agents] = await Promise.all([
    supabase.from('superior_project_overview').select('*',{count:'exact'}).order('updated_at',{ascending:false}).range((page-1)*24,page*24-1),
    supabase.from('superior_items').select('id,title,kind,due_on,verification_status').neq('verification_status','verified').lte('due_on',localDay()).order('due_on').order('id').limit(20),
    supabase.rpc('superior_activity'),
    supabase.from('superior_sessions').select('id,project_id,actor,branch,last_seen_at').eq('status','active').gt('last_seen_at',new Date(Date.now()-1800000).toISOString()).order('last_seen_at',{ascending:false}).limit(30),
  ]);
  if (portfolio.error || today.error || activity.error || agents.error) throw new Error('The workspace data could not be loaded.');
  const healthRows=portfolio.data.length ? await supabase.rpc('superior_health_batch',{p_projects:portfolio.data.map(p=>p.id)}) : {data:[],error:null};
  if(healthRows.error) throw new Error('Project health could not be loaded.');
  const inputs=new Map((healthRows.data??[]).map(row=>[row.id,row.data as unknown as HealthInput]));
  const scores=new Map([...inputs].map(([id,input])=>[id,health(input).score]));
  const insights=portfolio.data.flatMap(project=>{const input=inputs.get(project.id);return input?projectInsights(input,project.id).map(insight=>({...insight,projectName:project.name})):[];}).sort((a,b)=>a.priority-b.priority);
  const allItems=[...inputs.values()].flatMap(input=>input.items);
  const unverified=allItems.filter(item=>item.verification_status!=='verified');
  const totalWeight=portfolio.data.reduce((sum,p)=>sum+Number(p.total_weight),0);
  const verifiedWeight=portfolio.data.reduce((sum,p)=>sum+Number(p.verified_weight),0);
  const snapshotAt=new Date().toISOString();
  return <div className="space-y-8"><WorkspaceNav />
    <a href="/superior/atlas" className="s-atlas-record flex flex-wrap items-center justify-between gap-4"><span><span className="s-eyebrow">Explore your programs</span><strong className="text-xl">Open the living atlas</strong><span className="mt-2 block text-sm text-[var(--s-muted)]">Source context, functions, activity, work and risks across your workspace.</span></span><span aria-hidden="true" className="text-3xl">↗</span></a>
    <AgentsNow initial={agents.data}/>
    <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="mb-2 text-sm text-[var(--s-muted)]">{localDay()} · {portfolio.count ?? 0} projects</p><h1 className="text-4xl">Command centre</h1></div><a href="/superior/projects/new" className={buttonClass}>New project</a></div>
    <WorkspaceRefresh snapshotAt={snapshotAt} />
    <section aria-label="Portfolio pulse"><div className="s-section-heading"><h2 className="text-lg">Portfolio pulse</h2><p className="text-xs text-[var(--s-muted)]">Across the {portfolio.data.length} projects on this page</p></div><div className="s-metrics">
      <div className="s-metric" data-tone="positive"><span className="s-eyebrow">Verified delivery</span><strong>{totalWeight?`${completion(verifiedWeight,totalWeight)}%`:'Not scoped'}</strong><p className="text-xs text-[var(--s-muted)]">{verifiedWeight} of {totalWeight} delivery weight</p></div>
      <div className="s-metric" data-tone="danger"><span className="s-eyebrow">Blocked work</span><strong>{unverified.filter(i=>i.status==='blocked').length}</strong><p className="text-xs text-[var(--s-muted)]">Unverified items needing action</p></div>
      <div className="s-metric" data-tone="violet"><span className="s-eyebrow">Awaiting verification</span><strong>{unverified.filter(i=>i.verification_status==='claimed_done').length}</strong><p className="text-xs text-[var(--s-muted)]">Completion claims to review</p></div>
      <div className="s-metric" data-tone="warning"><span className="s-eyebrow">Open risks</span><strong>{unverified.filter(i=>i.kind==='risk').length}</strong><p className="text-xs text-[var(--s-muted)]">Includes unverified closures</p></div>
    </div></section>
    <InsightTabs insights={insights} scope={`Recorded signals from the ${portfolio.data.length} projects on this page`} />
    <div className="grid gap-6 lg:grid-cols-2"><Panel title="Today and overdue"><p className="mb-3 text-xs text-[var(--s-muted)]">Up to 20 unverified items across the workspace, earliest due first.</p>{today.data.length ? <ul className="divide-y divide-[var(--s-border)]">{today.data.map(item => <li key={item.id} className="py-3"><a href={`/superior/items/${item.id}`} className="block py-2 font-semibold underline">{item.title}</a><div className="flex flex-wrap gap-2"><span className="s-badge" data-kind={item.kind}>{item.kind}</span><span className="text-xs text-[var(--s-muted)]">Due {item.due_on} · {item.verification_status.replaceAll('_',' ')}</span></div></li>)}</ul> : <p className="text-[var(--s-muted)]">No unverified items due today or earlier.</p>}</Panel><Panel title="Twelve-week activity"><ActivityStrip rows={activity.data} /></Panel></div>
    <section aria-labelledby="portfolio-heading"><h2 id="portfolio-heading" className="mb-5 text-2xl">Portfolio</h2>
      {portfolio.data.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{portfolio.data.map(project => <a key={project.id} href={`/superior/projects/${project.id}`} className="s-project-card flex items-center gap-5 rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-5 hover:border-[var(--s-accent)]"><HealthRing score={scores.get(project.id)??null} /><div className="min-w-0 flex-1"><span className="s-badge" data-tone={project.status==='active'?'info':'neutral'}>{project.status}</span><h3 className="my-2 break-words text-lg">{project.name}</h3><p className="text-xs text-[var(--s-muted)]">{project.item_count} items · {Number(project.total_weight)>0?`${completion(project.verified_weight,project.total_weight)}% verified`:'Delivery not scoped'}</p>{Number(project.total_weight)>0&&<progress className="s-progress mt-3" max={100} value={completion(project.verified_weight,project.total_weight)} aria-label={`${project.name} verified delivery`} />}<p className="mt-2 text-xs text-[var(--s-muted)]">{scores.get(project.id)===null?'Health not scored':`Health ${scores.get(project.id)??'unavailable'}`} · Open project ↗</p></div></a>)}</div> : <Panel><p>No projects on this page. <a href="/superior/projects/new" className="underline">Add a project</a> to start tracking work.</p></Panel>}
      <nav aria-label="Portfolio pages" className="mt-6 flex gap-5">{page>1 && <a className="underline" href={`/superior?page=${page-1}`}>Previous</a>}{(portfolio.count??0)>page*24 && <a className="underline" href={`/superior?page=${page+1}`}>Next</a>}</nav>
    </section>
  </div>;
}
