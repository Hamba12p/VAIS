import { completion, localDay } from './presentation';
type HealthItem = { kind:string; status:string; verification_status:string; weight:number; due_on:string|null; created_at:string; verified_at:string|null; probability:number|null; impact:number|null };
export type HealthInput = { project:{due_on:string|null;budget:number|null;currency:string;created_at:string};items:HealthItem[];expenses:number;other_currency_expenses:number;awaiting_since:string|null;last_event:string|null };
const dayMs=86400000;
const asDay=(date:string)=>date.length===10 ? date : localDay(new Date(date));
const age=(date:string,today:string)=>Math.max(0,Math.floor((Date.parse(`${today}T12:00:00Z`)-Date.parse(`${asDay(date)}T12:00:00Z`))/dayMs));
export function health(input:HealthInput,today=localDay()) {
  const deliverables=input.items.filter(i=>['task','milestone','bug'].includes(i.kind));
  const total=deliverables.reduce((n,i)=>n+Number(i.weight),0);
  const verified=deliverables.filter(i=>i.verification_status==='verified').reduce((n,i)=>n+Number(i.weight),0);
  const percent=completion(verified,total);
  const reasons:{label:string;penalty:number}[]=[];
  const add=(label:string,penalty:number)=>{if(penalty>0) reasons.push({label,penalty:Math.round(penalty)});};
  const slip=input.project.due_on && percent<100 ? age(input.project.due_on,today) : 0;
  add(`Project is ${slip} days past its due date`,Math.min(25,slip*2));
  const overdue=deliverables.filter(i=>i.due_on && i.due_on<today && i.verification_status!=='verified').length;
  add(`${overdue} unverified items are overdue`,Math.min(20,overdue*4));
  const risks=input.items.filter(i=>i.kind==='risk' && i.verification_status!=='verified');
  add(`${risks.length} open risks`,Math.min(20,risks.reduce((n,i)=>n+(i.probability??3)*(i.impact??3)/5,0)));
  const stale=age(input.last_event??input.project.created_at,today);
  add(`No recorded activity for ${stale} days`,Math.min(15,Math.max(0,stale-7)*1.5));
  const burn=input.project.budget && input.project.budget>0 ? Number(input.expenses)/Number(input.project.budget) : 0;
  add('Recorded spending is ahead of verified delivery',Math.min(15,Math.max(0,burn-percent/100-0.15)*20));
  const silence=input.awaiting_since ? age(input.awaiting_since,today) : 0;
  add(`Awaiting a client reply for ${silence} days`,Math.min(10,Math.max(0,silence-7)));
  const score=total>0 ? Math.max(0,100-reasons.reduce((n,r)=>n+r.penalty,0)) : null;
  const recent=deliverables.filter(i=>i.verification_status==='verified' && i.verified_at && asDay(i.verified_at)<=today && age(i.verified_at,today)<28).reduce((n,i)=>n+Number(i.weight),0);
  const velocity=recent/4;
  const remaining=Math.max(0,total-verified);
  const forecastDays=remaining===0 && total>0 ? 0 : velocity>0 ? Math.ceil(remaining/velocity*7) : null;
  const forecast=forecastDays===null ? null : new Date(Date.parse(`${today}T12:00:00Z`)+forecastDays*dayMs).toISOString().slice(0,10);
  const burndown=Array.from({length:28},(_,index)=>{
    const date=new Date(Date.parse(`${today}T12:00:00Z`)-(27-index)*dayMs).toISOString().slice(0,10);
    return {date,remaining:deliverables.filter(i=>asDay(i.created_at)<=date && !(i.verification_status==='verified' && i.verified_at && asDay(i.verified_at)<=date)).reduce((n,i)=>n+Number(i.weight),0)};
  });
  return {score,reasons,percent,total,verified,velocity,forecast,burndown,otherCurrencyExpenses:Number(input.other_currency_expenses)};
}
export function renewalBand(renewsOn:string|null,today=localDay()) {
  if(!renewsOn) return null;
  const days=Math.ceil((Date.parse(renewsOn)-Date.parse(today))/dayMs);
  return days<=0 ? {days,label:'Due or overdue',severity:'urgent'} : days<=3 ? {days,label:'Due within 3 days',severity:'urgent'} : days<=14 ? {days,label:'Due within 14 days',severity:'soon'} : days<=30 ? {days,label:'Due within 30 days',severity:'upcoming'} : null;
}
export function costTotals(assets:{monthly_cost:number;currency:string}[]) {
  const totals=new Map<string,number>(); for(const asset of assets) totals.set(asset.currency,(totals.get(asset.currency)??0)+Math.round(Number(asset.monthly_cost)*100));
  return [...totals].map(([currency,cents])=>({currency,amount:cents/100}));
}
