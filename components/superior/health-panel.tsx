import { health,type HealthInput } from '@/lib/superior/health';
import { Panel } from './ui';
import { ProgressRing } from './charts';
export function HealthPanel({input}:{input:HealthInput}) {
  const result=health(input);const maximum=Math.max(1,...result.burndown.map(p=>p.remaining));
  const points=result.burndown.map((p,i)=>`${i/27*600},${130-p.remaining/maximum*120}`).join(' ');
  return <div className="grid gap-6 lg:grid-cols-2"><Panel title="Health and verified delivery">
    <div className="mb-5 flex flex-wrap items-center gap-6"><ProgressRing value={result.total?result.percent:null} /><div><p className="text-3xl">{result.score===null?'Not scored':`${result.score}/100`}</p><p className="text-sm text-[var(--s-muted)]">{result.verified} of {result.total} delivery weight verified</p><span className="s-badge mt-2" data-tone={result.score===null?'neutral':result.score>=80?'positive':result.score>=50?'warning':'danger'}>{result.score===null?'Scope needed':result.score>=80?'Low recorded penalties':result.score>=50?'Needs attention':'High recorded penalties'}</span></div></div>
    {result.reasons.length ? <ul className="space-y-2 text-sm">{result.reasons.map(reason=><li key={reason.label}>{reason.label}: −{reason.penalty}</li>)}</ul> : <p className="text-sm text-[var(--s-muted)]">{result.score===null?'Add tasks, milestones or bugs to establish delivery scope.':'No health penalties in the recorded data.'}</p>}
    {result.otherCurrencyExpenses>0 && <p className="mt-4 text-xs text-[var(--s-muted)]">{result.otherCurrencyExpenses} expenses in other currencies are excluded from budget burn. No exchange rate is assumed.</p>}
    <p className="mt-4 text-xs text-[var(--s-muted)]">Unrated risks use 3/5 likelihood and impact until assessed. Claimed risk closures remain open until verified.</p>
  </Panel><Panel title="Velocity and current-scope burndown">
    <p className="mb-2">{result.velocity.toFixed(2)} verified weight per week over the last 28 days.</p>
    <p className="mb-5 text-sm text-[var(--s-muted)]">{result.forecast ? `At that pace, remaining scope finishes around ${result.forecast}.` : 'A forecast needs verified delivery history.'}</p>
    <svg viewBox="0 0 600 150" className="w-full" role="img" aria-label="Remaining delivery weight in current scope over the last 28 days"><line x1="0" y1="130" x2="600" y2="130" stroke="var(--s-border)" /><polyline points={points} fill="none" stroke="var(--s-accent)" strokeWidth="3" /></svg>
    <p className="text-xs text-[var(--s-muted)]">Current items only, using creation and verification dates. Deleted scope is excluded.</p>
  </Panel></div>;
}
