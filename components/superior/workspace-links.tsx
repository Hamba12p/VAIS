'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const destinations = [
  { id: 'atlas', label: 'Living atlas', href: '/superior/atlas', group: 'Overview', symbol: '◎' },
  { id: 'home', label: 'Command centre', href: '/superior', group: 'Overview', symbol: '◈' },
  { id: 'new', label: 'New project', href: '/superior/projects/new', group: 'Work', symbol: '+' },
  { id: 'review', label: 'Review inbox', href: '/superior/review', group: 'Work', symbol: '✓' },
  { id: 'agents', label: 'Agent access', href: '/superior/tokens', group: 'Access', symbol: '◇' },
  { id: 'security', label: 'Security', href: '/superior/security', group: 'Access', symbol: '⊙' },
  { id: 'comms', label: 'Communications', href: '/superior/comms', group: 'Collaboration', symbol: '↗' },
  { id: 'weekly', label: 'Weekly review', href: '/superior/weekly', group: 'Collaboration', symbol: '▤' },
  { id: 'tools', label: 'Workspace tools', href: '/superior/power', group: 'Tools', symbol: '⌘' },
] as const;
const key = 'superior.navigation.v1';
type Preferences = { enabled: boolean; pinned: string[]; visits: Record<string, number> };
const defaults = (): Preferences => ({ enabled: false, pinned: [], visits: {} });
function read(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (value?.enabled !== true) return defaults();
    return { enabled: true, pinned: destinations.filter(d => Array.isArray(value.pinned) && value.pinned.includes(d.id)).map(d => d.id), visits: Object.fromEntries(destinations.map(d => [d.id, Number.isSafeInteger(value.visits?.[d.id]) ? Math.max(0, Math.min(100000, value.visits[d.id])) : 0])) };
  } catch { return defaults(); }
}
export function WorkspaceLinks() {
  const pathname = usePathname();
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [storageFailed, setStorageFailed] = useState(false);
  useEffect(() => { setPreferences(read()); }, []);
  function save(next: Preferences) {
    setPreferences(next);
    try { if (next.enabled) localStorage.setItem(key, JSON.stringify(next)); else localStorage.removeItem(key); setStorageFailed(false); }
    catch { setStorageFailed(true); }
  }
  const shortcuts = destinations.filter(d => preferences.pinned.includes(d.id));
  const frequent = preferences.enabled ? [...destinations].filter(d => !preferences.pinned.includes(d.id) && preferences.visits[d.id] > 0).sort((a, b) => preferences.visits[b.id] - preferences.visits[a.id]).slice(0, 3) : [];
  const link = (d: typeof destinations[number]) => <a href={d.href} className="s-nav-link" aria-current={pathname === d.href ? 'page' : undefined} onClick={() => {
    if (preferences.enabled) save({ ...preferences, visits: { ...preferences.visits, [d.id]: Math.min(100000, (preferences.visits[d.id] ?? 0) + 1) } });
  }}><span aria-hidden="true" className="s-nav-symbol">{d.symbol}</span>{d.label}</a>;
  return <div className="min-w-0 flex-1">
    <nav aria-label="Workspace" className="s-nav-groups">{['Overview', 'Work', 'Access', 'Collaboration', 'Tools'].map(group => <div key={group} className="s-nav-group" data-group={group}><span className="s-eyebrow">{group}</span><ul>{destinations.filter(d => d.group === group).map(d => <li key={d.id}>{link(d)}</li>)}</ul></div>)}</nav>
    {preferences.enabled && (shortcuts.length > 0 || frequent.length > 0) && <nav aria-label="Your shortcuts" className="s-shortcuts"><span className="s-eyebrow">Your shortcuts</span>{shortcuts.map(d => <span key={d.id}>{link(d)}</span>)}{frequent.map(d => <span key={d.id}>{link(d)}</span>)}</nav>}
    <details className="s-personalise"><summary>Personalise navigation</summary><div className="mt-3 space-y-3"><p className="text-xs text-[var(--s-muted)]">Pin destinations and surface your most used sections. Stored only on this device; the main navigation stays in place.</p><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={preferences.enabled} onChange={event => save(event.target.checked ? { ...preferences, enabled: true } : defaults())} />Remember my shortcuts and usage</label>
      {preferences.enabled && <fieldset><legend className="mb-2 text-xs">Pin destinations</legend><div className="flex flex-wrap gap-2">{destinations.map(d => <button type="button" className="s-button-secondary" key={d.id} aria-pressed={preferences.pinned.includes(d.id)} onClick={() => save({ ...preferences, pinned: preferences.pinned.includes(d.id) ? preferences.pinned.filter(id => id !== d.id) : [...preferences.pinned, d.id] })}>{d.label}</button>)}</div></fieldset>}
      <button type="button" className="s-button-secondary" onClick={() => save(defaults())}>Reset personalisation</button>{storageFailed && <p role="status" className="text-sm">Device storage is unavailable. Changes apply to this visit only.</p>}
    </div></details>
  </div>;
}
