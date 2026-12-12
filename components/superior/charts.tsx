import { activityDays } from '@/lib/superior/presentation';
export function ProgressRing({ value }: { value:number|null }) {
  return <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0" role="img" aria-label={value===null?'Delivery scope not established':`${value}% verified completion`}>
    <circle cx="40" cy="40" r="32" fill="none" stroke="var(--s-border)" strokeWidth="5" />
    {value!==null&&<circle cx="40" cy="40" r="32" fill="none" stroke="var(--s-accent)" strokeWidth="5" pathLength="100" strokeDasharray={`${value} 100`} transform="rotate(-90 40 40)" />}
    <text x="40" y="45" textAnchor="middle" fill="currentColor" fontSize="17">{value===null?'N/A':`${value}%`}</text>
  </svg>;
}
export function ActivityStrip({ rows }: { rows:{day:string;total:number}[] }) {
  const days = activityDays(rows);
  return <div><svg viewBox="0 0 300 170" className="max-h-44 w-full" role="img" aria-label="Activity across the last twelve weeks">
    {days.map((day,i) => <rect key={day.day} x={Math.floor(i/7)*25} y={(i%7)*24} width="19" height="18" rx="3" fill={day.total ? 'var(--s-accent)' : 'var(--s-border)'} opacity={day.total ? Math.min(1,0.3+day.total*0.1) : 0.4}><title>{`${day.day}: ${day.total} events`}</title></rect>)}
  </svg><p className="mt-3 text-sm text-[var(--s-muted)]">{days.reduce((sum,d)=>sum+d.total,0)} events in the last 84 days. Oldest week on the left.</p></div>;
}
export function HealthRing({score}:{score:number|null}) {
  return <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0" role="img" aria-label={score===null?'Health not scored':`Health ${score} out of 100`}>
    <circle cx="40" cy="40" r="32" fill="none" stroke="var(--s-border)" strokeWidth="5" />
    {score!==null && <circle cx="40" cy="40" r="32" fill="none" stroke={score>=80?'var(--s-accent)':score>=50?'var(--s-warning)':'var(--s-danger)'} strokeWidth="5" pathLength="100" strokeDasharray={`${score} 100`} transform="rotate(-90 40 40)" />}
    <text x="40" y="45" textAnchor="middle" fill="currentColor" fontSize="17">{score??'N/A'}</text>
  </svg>;
}
