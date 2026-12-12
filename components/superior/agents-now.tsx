'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
type Agent = { id: string; project_id: string; actor: string; branch: string | null; last_seen_at: string };
export function AgentsNow({ initial }: { initial: Agent[] }) {
  const [agents, setAgents] = useState(initial);
  const [stale, setStale] = useState(false);
  const [pending, setPending] = useState(false);
  const [updated, setUpdated] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => { setAgents(initial); setStale(false); }, [initial]);
  const refresh = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setPending(true);
    try {
      const response = await fetch('/api/superior/agents', { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!Array.isArray(result.agents) || !result.agents.every((a: Agent) => a && typeof a.id === 'string' && typeof a.project_id === 'string' && typeof a.actor === 'string' && typeof a.last_seen_at === 'string')) throw new Error();
      if (request.current === controller) { setAgents(result.agents); setUpdated(new Date().toISOString()); setStale(false); }
    } catch { if (request.current === controller) setStale(true); }
    finally { clearTimeout(timeout); if (request.current === controller) { request.current = null; setPending(false); } }
  }, []);
  useEffect(() => {
    const whenVisible = () => { if (!document.hidden) void refresh(); };
    const timer = setInterval(whenVisible, 30000);
    document.addEventListener('visibilitychange', whenVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', whenVisible); const controller=request.current; request.current=null; controller?.abort(); };
  }, [refresh]);
  const counts = new Map<string, number>();
  for (const agent of agents) counts.set(agent.project_id, (counts.get(agent.project_id) ?? 0) + 1);
  return <aside aria-label="Active agents" className="rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-4">
    <div className="s-section-heading"><div><h2 className="text-sm font-semibold">Agents now <span className="s-count ml-2">{agents.length}</span></h2><p className="mt-1 text-xs text-[var(--s-muted)]">Sessions seen in the last 30 minutes. Checks every 30 seconds while visible.</p></div><button type="button" className="s-button-secondary" disabled={pending} onClick={() => void refresh()}>{pending ? 'Checking…' : 'Refresh agents'}</button></div>
    <p role="status" className="mb-2 text-xs text-[var(--s-muted)]">{stale ? 'Refresh unavailable. Showing the last recorded snapshot; activity may have changed.' : updated ? 'Checked at ' + new Date(updated).toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi' }) + ' EAT' : 'Initial server snapshot'}</p>
    {!agents.length ? <p className="text-sm text-[var(--s-muted)]">No recent active sessions.</p> : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{agents.map(agent => <li key={agent.id} className="s-agent-card"><span className="s-badge" data-actor={agent.actor}>{agent.actor}</span><a className="mt-2 block break-words py-2 text-sm underline" href={'/superior/projects/' + agent.project_id + '/sessions'}>{agent.branch ?? 'Unknown branch'} · Open session</a><p className="text-xs text-[var(--s-muted)]">Last seen {new Date(agent.last_seen_at).toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi' })} EAT</p>{(counts.get(agent.project_id) ?? 0) > 1 && <span className="s-badge mt-2" data-tone="warning">Concurrent work</span>}</li>)}</ul>}
  </aside>;
}
