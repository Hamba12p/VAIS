import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId, pageNumber } from '@/lib/superior/forms';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel, fieldClass } from '@/components/superior/ui';
import { ItemForm } from '@/components/superior/domain-forms';
import { ItemViews } from '@/components/superior/item-views';
import { HealthPanel } from '@/components/superior/health-panel';
import { WorkspaceRefresh } from '@/components/superior/workspace-refresh';
import { InsightTabs } from '@/components/superior/insight-tabs';
import { itemKinds, rankItems, projectInsights } from '@/lib/superior/workspace-insights';
import { localDay } from '@/lib/superior/presentation';
import type { HealthInput } from '@/lib/superior/health';

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; page?: string; tab?: string; kind?: string; filter?: string; sort?: string }> }) {
  const { supabase } = await requireOwner();
  const { id } = await params;
  const query = await searchParams;
  if (!entityId.safeParse(id).success) notFound();
  const page = pageNumber(query.page);
  const view = ['board', 'list', 'timeline'].includes(query.view ?? '') ? query.view! : 'board';
  const kind = itemKinds.find(k => k === query.kind) ?? '';
  const filter = ['unverified', 'blocked', 'claims', 'overdue', 'verified'].includes(query.filter ?? '') ? query.filter! : '';
  const sort = ['recent', 'weight', 'due'].includes(query.sort ?? '') ? query.sort! : 'attention';
  const base = '/superior/projects/' + id;
  const href = (changes: Record<string, string>) => {
    const values = new URLSearchParams({ view, kind, filter, sort, ...changes });
    for (const [key, value] of [...values]) if (!value) values.delete(key);
    return base + '?' + values;
  };
  let itemQuery = supabase.from('superior_items').select('*', { count: 'exact' }).eq('project_id', id);
  if (kind) itemQuery = itemQuery.eq('kind', kind);
  if (filter === 'verified') itemQuery = itemQuery.eq('verification_status', 'verified');
  else if (filter) itemQuery = itemQuery.neq('verification_status', 'verified');
  if (filter === 'blocked') itemQuery = itemQuery.eq('status', 'blocked');
  if (filter === 'claims') itemQuery = itemQuery.eq('verification_status', 'claimed_done');
  if (filter === 'overdue') itemQuery = itemQuery.in('kind', ['task', 'milestone', 'bug']).lt('due_on', localDay());
  if (sort === 'recent') itemQuery = itemQuery.order('created_at', { ascending: false });
  else if (sort === 'weight') itemQuery = itemQuery.order('weight', { ascending: false }).order('due_on', { ascending: true, nullsFirst: false });
  else itemQuery = itemQuery.order('due_on', { ascending: true, nullsFirst: false }).order('weight', { ascending: false });
  const [project, items, events, healthData] = await Promise.all([
    supabase.from('superior_projects').select('*').eq('id', id).maybeSingle(),
    itemQuery.order('id').range((page - 1) * 50, page * 50 - 1),
    supabase.from('superior_events').select('id,summary,actor,provenance,created_at').eq('project_id', id).order('created_at', { ascending: false }).limit(30),
    supabase.rpc('superior_health_data', { p_project: id }),
  ]);
  if (project.error || items.error || events.error || healthData.error) throw new Error('The project workspace could not be loaded.');
  if (!project.data) notFound();
  const input = healthData.data as unknown as HealthInput | null;
  const shown = sort === 'attention' ? rankItems(items.data) : items.data;
  const tabs = [
    ['Items', href({})], ['Activity', href({ tab: 'activity' })], ['Infrastructure', base + '/assets'],
    ['Sessions', base + '/sessions'], ['Communications', base + '/comms'],
    ['Source context', base + '/context'], ['Operations', base + '/operations'], ['Settings', base + '/settings'],
  ];
  return <div className="space-y-8"><WorkspaceNav />
    <div><p className="mb-2 text-sm text-[var(--s-muted)]">{project.data.status}{project.data.due_on && ' · Due ' + project.data.due_on}</p><h1 className="break-words text-4xl">{project.data.name}</h1><p className="mt-4 max-w-3xl whitespace-pre-wrap text-[var(--s-muted)]">{project.data.description}</p></div>
    <nav aria-label="Project tabs" className="s-tabs border-b border-[var(--s-border)] pb-4">{tabs.map(([label, url], index) => <a key={label} href={url} aria-current={(index === 0 && query.tab !== 'activity') || (index === 1 && query.tab === 'activity') ? 'page' : undefined} className="s-tab">{label}</a>)}</nav>
    <WorkspaceRefresh snapshotAt={new Date().toISOString()} />
    {input && <><HealthPanel input={input} /><InsightTabs insights={projectInsights(input, id)} scope="Recorded signals from this project" /></>}
    {query.tab === 'activity' ? <Panel title="Recent activity">{events.data.length ? <ol className="divide-y divide-[var(--s-border)]">{events.data.map(event => <li key={event.id} className="py-4"><p>{event.summary}</p><div className="mt-2 flex flex-wrap items-center gap-2"><span className="s-badge" data-actor={event.actor}>{event.actor}</span><p className="text-xs text-[var(--s-muted)]">{event.provenance.replaceAll('_', ' ')} · {new Date(event.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Kampala' })}</p></div></li>)}</ol> : <p>No activity recorded.</p>}</Panel> : <>
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-2xl">Items ({items.count ?? 0}{kind || filter ? ' matching' : ''})</h2><nav aria-label="Item views" className="s-tabs">{['board', 'list', 'timeline'].map(v => <a key={v} href={href({ view: v })} aria-current={v === view ? 'page' : undefined} className="s-tab">{v}</a>)}</nav></div>
      <form className="s-filter-bar" action={base}><input type="hidden" name="view" value={view} />
        <label>Category<select name="kind" defaultValue={kind} className={fieldClass}><option value="">All categories</option>{itemKinds.map(k => <option key={k} value={k}>{k}</option>)}</select></label>
        <label>Show<select name="filter" defaultValue={filter} className={fieldClass}><option value="">All items</option><option value="unverified">Unverified</option><option value="blocked">Blocked</option><option value="claims">Completion claims</option><option value="overdue">Overdue delivery</option><option value="verified">Verified</option></select></label>
        <label>Order<select name="sort" defaultValue={sort} className={fieldClass}><option value="attention">Attention on this page</option><option value="due">Earliest due</option><option value="weight">Declared weight</option><option value="recent">Newest first</option></select></label>
        <button className="s-button-secondary">Apply filters</button><a href={href({ kind: '', filter: '', sort: 'attention' })} className="s-button-secondary">Clear filters</a>
      </form>
      <p className="text-xs text-[var(--s-muted)]">{sort === 'attention' ? 'Attention order on this page: overdue, blocked, due soon, claims, risks, active, then backlog. Verified items follow. Pages are selected by due date and declared weight; this is not a project-wide priority score.' : 'Order applies across all matching items.'} Declared weight describes scope, not measured business value. Showing up to 50 items on page {page}.</p>
      <ItemViews items={shown} view={view} filtered={Boolean(kind || filter)} />
      <nav aria-label="Item pages" className="flex gap-5">{page > 1 && <a href={href({ page: String(page - 1) })} className="s-button-secondary">Previous</a>}{(items.count ?? 0) > page * 50 && <a href={href({ page: String(page + 1) })} className="s-button-secondary">Next</a>}</nav>
      <details id="add-item" className="rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-6"><summary className="cursor-pointer text-lg">Add an item</summary><div className="mt-6"><ItemForm projectId={id} /></div></details>
    </>}
  </div>;
}
