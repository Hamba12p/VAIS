import type { Item } from '@/lib/superior/database.types';
import { moveItem } from '@/app/(superior)/superior/actions';
import { fieldClass } from './ui';
function ItemCard({ item }: { item:Item }) {
  return <article className="rounded-lg border border-[var(--s-border)] bg-[var(--s-panel)] p-4"><a href={`/superior/items/${item.id}`} className="block break-words font-semibold underline">{item.title}</a><p className="my-2 text-xs text-[var(--s-muted)]">{item.kind} · {item.verification_status.replaceAll('_',' ')}{item.due_on && ` · Due ${item.due_on}`}</p><form action={moveItem} className="flex items-end gap-2"><input type="hidden" name="id" value={item.id} /><label className="min-w-0 flex-1 text-xs">Move to<select name="status" defaultValue={item.status} className={fieldClass}>{['backlog','active','blocked','done'].map(s => <option key={s}>{s}</option>)}</select></label><button className="min-h-10 rounded border border-[var(--s-input-border)] px-3 text-xs">Move</button></form></article>;
}
export function ItemViews({ items, view }: { items:Item[];view:string }) {
  if (!items.length) return <p className="py-8 text-[var(--s-muted)]">No items on this page. Add an item below.</p>;
  if (view === 'board') return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{['backlog','active','blocked','done'].map(status => <section key={status} aria-label={status} className="space-y-3"><h3 className="text-sm uppercase tracking-wider">{status} ({items.filter(i=>i.status===status).length})</h3>{items.filter(i=>i.status===status).map(item => <ItemCard key={item.id} item={item} />)}</section>)}</div>;
  if (view === 'timeline') {
    const scheduled=items.filter(i=>i.due_on || i.starts_on); const unscheduled=items.filter(i=>!i.due_on && !i.starts_on);
    const dates=scheduled.flatMap(i=>[Date.parse(i.starts_on??i.due_on!),Date.parse(i.due_on??i.starts_on!)]);
    const min=Math.min(...dates); const span=Math.max(86400000,Math.max(...dates)-min);
    return <div className="space-y-5">{scheduled.length>0 && <><p className="text-sm text-[var(--s-muted)]">{new Date(min).toISOString().slice(0,10)} to {new Date(min+span).toISOString().slice(0,10)}</p><div className="overflow-x-auto"><svg viewBox={`0 0 900 ${scheduled.length*46}`} className="min-w-[600px]" role="img" aria-label="Scheduled item timeline">{scheduled.map((item,index) => { const start=Date.parse(item.starts_on??item.due_on!);const end=Date.parse(item.due_on??item.starts_on!);return <a key={item.id} href={`/superior/items/${item.id}`}><title>{`${item.title}: ${item.starts_on??'No start date'} to ${item.due_on??'No due date'}`}</title><text x="0" y={index*46+24} fill="currentColor" fontSize="13">{item.title.length>30 ? `${item.title.slice(0,29)}…` : item.title}</text><rect x={260+(start-min)/span*600} y={index*46+8} width={Math.max(8,(end-start)/span*600)} height="24" rx="4" fill="var(--s-accent)" /></a>; })}</svg></div></>}{unscheduled.length>0 && <section><h3 className="mb-4">Unscheduled</h3><div className="grid gap-3 md:grid-cols-2">{unscheduled.map(i=><ItemCard key={i.id} item={i} />)}</div></section>}</div>;
  }
  return <div className="grid gap-3 md:grid-cols-2">{items.map(item=><ItemCard key={item.id} item={item} />)}</div>;
}
