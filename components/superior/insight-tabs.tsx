'use client';
import { useId, useRef, useState } from 'react';
import type { WorkspaceInsight } from '@/lib/superior/workspace-insights';

const tabs = [{ id: 'actions', label: 'Next actions' }, { id: 'risks', label: 'Risks and signals' }, { id: 'delivery', label: 'Delivery' }] as const;
export function InsightTabs({ insights, scope }: { insights: (WorkspaceInsight & { projectName?: string })[]; scope: string }) {
  const [selected, setSelected] = useState(0);
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const visible = insights.filter(i => i.category === tabs[selected].id);
  return <section className="s-insight-panel" aria-label="Workspace insights">
    <div className="s-section-heading"><div><p className="s-eyebrow">A clearer next step</p><h2 className="text-xl">Workspace insights</h2></div><p className="text-xs text-[var(--s-muted)]">{scope}</p></div>
    <div role="tablist" aria-label="Insight categories" className="s-tabs" onKeyDown={event => {
      let next = selected;
      if (event.key === 'ArrowRight') next = (selected + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (selected + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault(); setSelected(next); buttons.current[next]?.focus();
    }}>{tabs.map((tab, index) => <button key={tab.id} ref={node => { buttons.current[index] = node; }} id={`${id}-${tab.id}`} role="tab" aria-selected={selected === index} aria-controls={`${id}-panel`} tabIndex={selected === index ? 0 : -1} onClick={() => setSelected(index)} className="s-tab">{tab.label}<span className="s-count">{insights.filter(i => i.category === tab.id).length}</span></button>)}</div>
    <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tabs[selected].id}`} tabIndex={0} className="s-insight-content">
      {visible.length ? <ul className="s-insight-grid">{visible.map(item => <li key={item.id} className="s-insight" data-tone={item.tone}>
        {item.projectName && <p className="s-eyebrow">{item.projectName}</p>}
        <h3 className="font-semibold">{item.title}</h3><p className="mt-2 text-sm text-[var(--s-muted)]">{item.detail}</p><a className="s-action-link mt-4" href={item.href}>{item.action}<span aria-hidden="true"> ↗</span></a>
      </li>)}</ul> : <div className="s-empty"><h3 className="font-semibold">{selected === 0 ? 'No immediate actions in this view' : selected === 1 ? 'No risk signals in this view' : 'No delivery scope in this view'}</h3><p className="mt-2 text-sm text-[var(--s-muted)]">{selected === 2 ? 'Open a project to define its tasks and milestones.' : 'This reflects the recorded data for the projects shown. Review project details for context.'}</p></div>}
    </div>
  </section>;
}
