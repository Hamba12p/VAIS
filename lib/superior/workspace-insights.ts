import type { Item } from './database.types';
import { health, type HealthInput } from './health';
import { localDay } from './presentation';

export type AttentionItem = Pick<Item, 'id' | 'kind' | 'status' | 'verification_status' | 'weight' | 'due_on' | 'created_at'>;
export const itemKinds = ['task', 'milestone', 'bug', 'risk', 'decision', 'idea'] as const;

export function attention(item: AttentionItem, today = localDay()) {
  if (item.verification_status === 'verified') return { order: 7, label: 'Verified', tone: 'positive' };
  const validDue = item.due_on && /^\d{4}-\d{2}-\d{2}$/.test(item.due_on) && Number.isFinite(Date.parse(item.due_on)) && new Date(item.due_on).toISOString().slice(0, 10) === item.due_on ? item.due_on : null;
  if (validDue && validDue < today) return { order: 0, label: 'Overdue · unverified', tone: 'danger' };
  if (item.status === 'blocked') return { order: 1, label: 'Needs unblocking', tone: 'danger' };
  const days = validDue ? (Date.parse(validDue) - Date.parse(today)) / 86400000 : null;
  if (days !== null && days >= 0 && days <= 7) return { order: 2, label: days === 0 ? 'Due today' : 'Due within 7 days', tone: 'warning' };
  if (item.verification_status === 'claimed_done' || item.status === 'done') return { order: 3, label: 'Awaiting verification', tone: 'violet' };
  if (item.kind === 'risk') return { order: 4, label: 'Open risk', tone: 'warning' };
  if (item.status === 'active') return { order: 5, label: 'In progress', tone: 'info' };
  return { order: 6, label: 'Ready to prioritise', tone: 'neutral' };
}

export function rankItems<T extends AttentionItem>(items: T[], today = localDay()): T[] {
  return [...items].sort((a, b) => attention(a, today).order - attention(b, today).order
    || (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999')
    || Number(b.weight) - Number(a.weight)
    || a.created_at.localeCompare(b.created_at)
    || a.id.localeCompare(b.id));
}

export type WorkspaceInsight = { id: string; category: 'actions' | 'risks' | 'delivery'; title: string; detail: string; href: string; action: string; tone: string; priority: number };
export function projectInsights(input: HealthInput, projectId: string, today = localDay()): WorkspaceInsight[] {
  const result = health(input, today);
  const base = `/superior/projects/${projectId}`;
  const open = input.items.filter(i => i.verification_status !== 'verified');
  const blocked = open.filter(i => i.status === 'blocked').length;
  const overdue = open.filter(i => ['task', 'milestone', 'bug'].includes(i.kind) && i.due_on && i.due_on < today).length;
  const claims = open.filter(i => i.verification_status === 'claimed_done').length;
  const risks = open.filter(i => i.kind === 'risk');
  const insights: WorkspaceInsight[] = [];
  if (overdue) insights.push({ id: `${projectId}-overdue`, category: 'actions', title: `${overdue} overdue ${overdue===1?'deliverable':'deliverables'}`, detail: 'Review dates and completion evidence before accepting delivery.', href: `${base}?filter=overdue`, action: 'Review overdue work', tone: 'danger', priority: 0 });
  if (blocked) insights.push({ id: `${projectId}-blocked`, category: 'actions', title: `${blocked} blocked ${blocked===1?'item':'items'}`, detail: 'Resolve the dependency or record the next unblock action.', href: `${base}?filter=blocked`, action: 'Open blocked items', tone: 'danger', priority: 1 });
  if (claims) insights.push({ id: `${projectId}-claims`, category: 'actions', title: `${claims} completion ${claims===1?'claim':'claims'}`, detail: 'Reported completion is awaiting independent evidence or owner approval.', href: `${base}?filter=claims`, action: 'Review claims', tone: 'violet', priority: 2 });
  if (risks.length) {
    const unrated = risks.filter(i => i.probability === null || i.impact === null).length;
    insights.push({ id: `${projectId}-risks`, category: 'risks', title: `${risks.length} open ${risks.length===1?'risk':'risks'}`, detail: unrated ? `${unrated} ${unrated===1?'still needs':'still need'} likelihood or impact ratings. Claimed closures remain open.` : 'Likelihood and impact are recorded. Review mitigations and closure evidence.', href: `${base}?kind=risk&filter=unverified`, action: 'Review risks', tone: 'warning', priority: 1 });
  }
  for (const [index, reason] of result.reasons.entries()) {
    if (reason.label.includes('unverified items') || reason.label.includes('open risks')) continue;
    const finance = reason.label.includes('spending');
    const reply = reason.label.includes('client reply');
    insights.push({ id: `${projectId}-health-${index}`, category: 'risks', title: reason.label, detail: result.score===null ? 'Recorded signal. A health score needs delivery scope first.' : `${reason.penalty} points deducted by the recorded health model.`, href: finance ? `${base}/operations` : reply ? `${base}/comms` : `${base}?tab=activity`, action: finance ? 'Review finances' : reply ? 'Review follow-ups' : 'Review activity', tone: 'warning', priority: 3 });
  }
  insights.push(result.total === 0
    ? { id: `${projectId}-scope`, category: 'delivery', title: 'Delivery scope not established', detail: 'Add tasks, milestones or bugs to establish a health score and verified progress.', href: `${base}#add-item`, action: 'Define delivery scope', tone: 'neutral', priority: 0 }
    : { id: `${projectId}-delivery`, category: 'delivery', title: `${result.percent}% verified delivery`, detail: `${result.verified} of ${result.total} declared weight verified. ${result.velocity > 0 ? `${result.velocity.toFixed(2)} weight verified per week over 28 days.` : 'No recent verified delivery pace to forecast from.'}`, href: base, action: 'Open delivery', tone: 'positive', priority: 4 });
  return insights.sort((a, b) => a.priority - b.priority);
}
