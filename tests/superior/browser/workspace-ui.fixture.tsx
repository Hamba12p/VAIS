// Isolated browser fixture. No application route or authentication bypass is installed.
import { createRoot } from 'react-dom/client';
import { WorkspaceLinks } from '../../../components/superior/workspace-links';
import { InsightTabs } from '../../../components/superior/insight-tabs';
import { WorkspaceRefresh } from '../../../components/superior/workspace-refresh';
import { AgentsNow } from '../../../components/superior/agents-now';
import { HealthPanel } from '../../../components/superior/health-panel';
import { ItemViews } from '../../../components/superior/item-views';
import { projectInsights, rankItems } from '../../../lib/superior/workspace-insights';
import type { HealthInput } from '../../../lib/superior/health';
import type { Item } from '../../../lib/superior/database.types';

const input: HealthInput = {
  project: { due_on: null, budget: null, currency: 'UGX', created_at: '2026-12-13' },
  items: [
    { kind: 'task', status: 'blocked', verification_status: 'open', weight: 3, due_on: '2026-12-12', created_at: '2026-12-01', verified_at: null, probability: null, impact: null },
    { kind: 'risk', status: 'done', verification_status: 'claimed_done', weight: 1, due_on: null, created_at: '2026-12-01', verified_at: null, probability: null, impact: null },
  ], expenses: 0, other_currency_expenses: 0, awaiting_since: null, last_event: '2026-12-13',
};
const items: Item[] = input.items.map((item, index) => ({ ...item, id: String(index), project_id: 'fixture', title: index ? 'Review migration risk and closure evidence' : 'Restore delivery checks for an exceptionally long project title', description: '', starts_on: null, verification_evidence: null, updated_at: '2026-12-13', search: null, scope_status: null, scope_cost: null, scope_currency: null, scope_days: null } as Item));
createRoot(document.getElementById('root')!).render(<div className="superior min-h-screen font-display bg-[var(--s-bg)] text-[var(--s-text)]"><main className="mx-auto max-w-7xl space-y-8 px-6 py-10">
  <WorkspaceLinks /><h1 className="text-4xl">Workspace component verification</h1>
  <WorkspaceRefresh snapshotAt="2026-12-13T09:00:00Z" />
  <AgentsNow initial={[{ id: 'one', project_id: 'fixture', actor: 'codex', branch: 'feature/workspace-navigation-with-a-long-branch-name', last_seen_at: '2026-12-13T09:00:00Z' }]} />
  <HealthPanel input={input} /><InsightTabs insights={projectInsights(input, 'fixture', '2026-12-13')} scope="Isolated test records" />
  <section aria-label="Task cards"><ItemViews items={rankItems(items, '2026-12-13')} view="list" /></section>
</main></div>);
