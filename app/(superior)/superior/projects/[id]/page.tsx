import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId, pageNumber } from '@/lib/superior/forms';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel } from '@/components/superior/ui';
import { ItemForm } from '@/components/superior/domain-forms';
import { ItemViews } from '@/components/superior/item-views';
import { HealthPanel } from '@/components/superior/health-panel';
import type { HealthInput } from '@/lib/superior/health';
export default async function ProjectPage({ params, searchParams }: { params:Promise<{id:string}>;searchParams:Promise<{view?:string;page?:string;tab?:string}> }) {
  const { supabase } = await requireOwner(); const { id } = await params; const query=await searchParams;
  if (!entityId.safeParse(id).success) notFound();
  const page=pageNumber(query.page); const view=['board','list','timeline'].includes(query.view??'') ? query.view! : 'board';
  const [project,items,events,healthData]=await Promise.all([
    supabase.from('superior_projects').select('*').eq('id',id).maybeSingle(),
    supabase.from('superior_items').select('*',{count:'exact'}).eq('project_id',id).order('created_at',{ascending:false}).range((page-1)*50,page*50-1),
    supabase.from('superior_events').select('id,summary,actor,provenance,created_at').eq('project_id',id).order('created_at',{ascending:false}).limit(30),
    supabase.rpc('superior_health_data',{p_project:id}),
  ]);
  if (project.error || items.error || events.error || healthData.error) throw new Error('The project workspace could not be loaded.'); if (!project.data) notFound();
  return <div className="space-y-8"><WorkspaceNav /><div><p className="mb-2 text-sm text-[var(--s-muted)]">{project.data.status}{project.data.due_on && ` · Due ${project.data.due_on}`}</p><h1 className="break-words text-4xl">{project.data.name}</h1><p className="mt-4 max-w-3xl whitespace-pre-wrap text-[var(--s-muted)]">{project.data.description}</p></div>
    <nav aria-label="Project tabs" className="flex flex-wrap gap-6 border-b border-[var(--s-border)] pb-4"><a href={`/superior/projects/${id}`} aria-current={query.tab!=='activity'?'page':undefined} className="underline">Items</a><a href={`/superior/projects/${id}?tab=activity`} aria-current={query.tab==='activity'?'page':undefined} className="underline">Activity</a><a href={`/superior/projects/${id}/assets`} className="underline">Infrastructure</a><a href={`/superior/projects/${id}/settings`} className="underline">Settings</a></nav>
    <a href={`/superior/projects/${id}/sessions`} className="inline-block underline">Session timeline and handoffs</a>
    <a href={`/superior/projects/${id}/comms`} className="ml-6 inline-block underline">Communications and reports</a>
    <a href={`/superior/projects/${id}/operations`} className="ml-6 inline-block underline">Finance, time and decisions</a>
    {healthData.data && <HealthPanel input={healthData.data as unknown as HealthInput} />}
    {query.tab==='activity' ? <Panel title="Recent activity">{events.data.length ? <ol className="divide-y divide-[var(--s-border)]">{events.data.map(event=><li key={event.id} className="py-4"><p>{event.summary}</p><p className="text-xs text-[var(--s-muted)]">{event.actor} · {event.provenance.replaceAll('_',' ')} · {new Date(event.created_at).toLocaleString('en-GB',{timeZone:'Africa/Kampala'})}</p></li>)}</ol> : <p>No activity recorded.</p>}</Panel> : <>
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-2xl">Items ({items.count??0})</h2><nav aria-label="Item views" className="flex gap-4">{['board','list','timeline'].map(v=><a key={v} href={`/superior/projects/${id}?view=${v}`} aria-current={v===view?'page':undefined} className="underline">{v}</a>)}</nav></div>
      <ItemViews items={items.data} view={view} /><nav aria-label="Item pages" className="flex gap-5">{page>1 && <a href={`?view=${view}&page=${page-1}`} className="underline">Previous</a>}{(items.count??0)>page*50 && <a href={`?view=${view}&page=${page+1}`} className="underline">Next</a>}</nav>
      <details className="rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-6"><summary className="cursor-pointer text-lg">Add an item</summary><div className="mt-6"><ItemForm projectId={id} /></div></details>
    </>}
  </div>;
}
