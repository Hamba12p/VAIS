import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attention, rankItems, projectInsights, type AttentionItem } from '../../lib/superior/workspace-insights';
import { health, type HealthInput } from '../../lib/superior/health';

const today = '2026-12-13';
const item = (id: string, patch: Partial<AttentionItem> = {}): AttentionItem => ({ id, kind: 'task', status: 'backlog', verification_status: 'open', weight: 1, due_on: null, created_at: '2026-12-01T00:00:00Z', ...patch });
const scope = (items: HealthInput['items'] = []): HealthInput => ({ project: { due_on: null, budget: null, currency: 'UGX', created_at: today }, items, expenses: 0, other_currency_expenses: 0, awaiting_since: null, last_event: today });
const healthItem = (patch: Partial<HealthInput['items'][number]> = {}): HealthInput['items'][number] => ({ kind: 'task', status: 'active', verification_status: 'open', weight: 1, due_on: null, created_at: today, verified_at: null, probability: null, impact: null, ...patch });

test('completion claims remain unresolved even when status is done', () => {
  const claimed = item('claim', { status: 'done', verification_status: 'claimed_done', due_on: '2026-12-12' });
  assert.equal(attention(claimed, today).order, 0);
  assert.equal(attention({ ...claimed, verification_status: 'verified' }, today).order, 7);
  assert.equal(attention(item('legacy', { status: 'done' }), today).label, 'Awaiting verification');
});

test('attention ordering is deterministic, explains priority and does not mutate the page', () => {
  const page = [item('backlog'), item('active', { status: 'active' }), item('claim', { verification_status: 'claimed_done' }), item('due', { due_on: today }), item('blocked', { status: 'blocked' }), item('overdue', { due_on: '2026-12-12' }), item('verified', { verification_status: 'verified', due_on: '2026-01-01' })];
  const before = structuredClone(page);
  assert.deepEqual(rankItems(page, today).map(i => i.id), ['overdue', 'blocked', 'due', 'claim', 'active', 'backlog', 'verified']);
  assert.deepEqual(page, before);
  assert.equal(attention(page[3], today).label, 'Due today');
  assert.equal(rankItems([item('z'), item('a')], today)[0].id, 'a');
});

test('calendar day boundaries and invalid dates do not create false urgency', () => {
  assert.equal(attention(item('a', { due_on: '2026-12-20' }), today).order, 2);
  assert.equal(attention(item('a', { due_on: '2026-12-21' }), today).order, 6);
  assert.equal(attention(item('a', { due_on: '2026-03-09' }), '2026-03-08').order, 2);
  for (const due_on of [null, '', 'invalid', '2026-02-30']) assert.equal(attention(item('a', { due_on }), today).order, 6);
});

test('unknown delivery scope stays unscored while independent risks remain visible', () => {
  const input = scope([healthItem({ kind: 'risk', status: 'done', verification_status: 'claimed_done' })]);
  assert.equal(health(input, today).score, null);
  const insights = projectInsights(input, 'project', today);
  assert.ok(insights.some(i => i.title === 'Delivery scope not established'));
  assert.ok(insights.some(i => i.title === '1 open risk' && i.detail.includes('1 still needs')));
  assert.ok(insights.some(i => i.href.endsWith('?kind=risk&filter=unverified')));
  assert.ok(!insights.some(i => i.title.includes('%')));
});

test('recommendations expose recorded blockers and claims without inventing financial or reply signals', () => {
  const input = scope([healthItem({ status: 'blocked' }), healthItem({ status: 'done', verification_status: 'claimed_done' })]);
  const insights = projectInsights(input, 'project', today);
  assert.ok(insights.some(i => i.href.endsWith('?filter=blocked')));
  assert.ok(insights.some(i => i.href.endsWith('?filter=claims')));
  assert.ok(!insights.some(i => i.href.endsWith('/operations') || i.href.endsWith('/comms')));
  assert.equal(insights.find(i => i.category === 'delivery')?.title, '0% verified delivery');
});

test('refreshing a snapshot does not change the recorded activity age or verified delivery', () => {
  const input = scope([healthItem({ weight: 5 }), healthItem({ weight: 5, status: 'done', verification_status: 'verified', verified_at: '2026-12-12T10:00:00Z' })]);
  input.last_event = '2026-11-13T10:00:00Z';
  const before = structuredClone(input);
  const first = projectInsights(input, 'project', today);
  assert.deepEqual(projectInsights(input, 'project', today), first);
  assert.deepEqual(input, before);
  assert.ok(first.some(i => i.title === 'No recorded activity for 30 days'));
  assert.ok(first.some(i => i.title === '50% verified delivery'));
});
