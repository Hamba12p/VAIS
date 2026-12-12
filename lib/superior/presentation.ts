export function localDay(now = new Date()) { return new Intl.DateTimeFormat('en-CA', { timeZone:'Africa/Kampala',year:'numeric',month:'2-digit',day:'2-digit' }).format(now); }
export function completion(verified: number, total: number) { return total > 0 ? Math.min(100,Math.max(0,Math.round(verified / total * 100))) : 0; }
export function activityDays(rows: { day:string; total:number }[], today = localDay()) {
  const counts = new Map(rows.map(row => [row.day,Number(row.total)]));
  return Array.from({ length:84 },(_,i) => { const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(date.getUTCDate() - (83-i)); const day=date.toISOString().slice(0,10); return { day,total:counts.get(day)??0 }; });
}
