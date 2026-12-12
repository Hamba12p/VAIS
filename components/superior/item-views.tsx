import type { Item } from '@/lib/superior/database.types';
import { moveItem } from '@/app/(superior)/superior/actions';
import { fieldClass } from './ui';
import { attention } from '@/lib/superior/workspace-insights';
function ItemCard({ item }: { item:Item }) {
  const reason=attention(item);
  return <article className="s-item-card rounded-lg border border-[var(--s-border)] bg-[var(--s-panel)] p-4" data-tone={reason.tone}><div className="mb-3 flex flex-wrap gap-2"><span className="s-badge" data-kind={item.kind}>{item.kind}</span><span className="s-badge" data-tone={reason.tone}>{reason.label}</span></div><a href={`/superior/items/${item.id}`} className="block break-words py-2 font-semibold underline">{item.title}</a><p className="my-2 text-xs text-[var(--s-muted)]">{item.status} · {item.verification_status.replaceAll('_',' ')}{item.due_on && ` · Due ${item.due_on}`}</p><p className="mb-3 text-xs text-[var(--s-muted)]">Declared weight {item.weight}</p><form action={moveItem} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={item.id} /><label className="min-w-0 flex-1 text-xs">Move to<select name="status" defaultValue={item.status} className={fieldClass}>{['backlog','active','blocked','done'].map(s => <option key={s}>{s}</option>)}</select></label><button className="s-button-secondary">Move</button></form></article>;
}
export function ItemViews({ items, view, filtered=false }: { items:Item[];view:string;filtered?:boolean }) {
  if (!items.length) return <div className="s-empty"><p>{filtered?'No items match these filters on this page. Clear the filters or return to an earlier page.':'No items on this page. Add an item below or return to an earlier page.'}</p></div>;
  if (view === 'board') return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{['backlog','active','blocked','done'].map(status => <section key={status} aria-label={status} className="space-y-3"><h3 className="text-sm uppercase tracking-wider">{status} ({items.filter(i=>i.status===status).length})</h3>{items.filter(i=>i.status===status).map(item => <ItemCard key={item.id} item={item} />)}</section>)}</div>;
  if (view === 'timeline') {
    const scheduled=items.filter(i=>i.due_on || i.starts_on); const unscheduled=items.filter(i=>!i.due_on && !i.starts_on);
    const dates=scheduled.flatMap(i=>[Date.parse(i.starts_on??i.due_on!),Date.parse(i.due_on??i.starts_on!)]);
    const min=Math.min(...dates); const span=Math.max(86400000,Math.max(...dates)-min);
    return <div className="space-y-5">{scheduled.length>0 && <><p className="text-sm text-[var(--s-muted)]">{new Date(min).toISOString().slice(0,10)} to {new Date(min+span).toISOString().slice(0,10)}</p><div className="overflow-x-auto"><svg viewBox={`0 0 900 ${scheduled.length*46}`} className="min-w-[600px]" role="img" aria-label="Scheduled item timeline">{scheduled.map((item,index) => { const start=Date.parse(item.starts_on??item.due_on!);const end=Date.parse(item.due_on??item.starts_on!);return <a key={item.id} href={`/superior/items/${item.id}`}><title>{`${item.title}: ${item.starts_on??'No start date'} to ${item.due_on??'No due date'}`}</title><text x="0" y={index*46+24} fill="currentColor" fontSize="13">{item.title.length>30 ? `${item.title.slice(0,29)}…` : item.title}</text><rect x={260+(start-min)/span*600} y={index*46+8} width={Math.max(8,(end-start)/span*600)} height="24" rx="4" fill="var(--s-accent)" /></a>; })}</svg></div></>}{unscheduled.length>0 && <section><h3 className="mb-4">Unscheduled</h3><div className="grid gap-3 md:grid-cols-2">{unscheduled.map(i=><ItemCard key={i.id} item={i} />)}</div></section>}</div>;
  }
  return <div className="grid gap-3 md:grid-cols-2">{items.map(item=><ItemCard key={item.id} item={item} />)}</div>;
}
