import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId,pageNumber } from '@/lib/superior/forms';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel,buttonClass } from '@/components/superior/ui';
import { AssetForm } from '@/components/superior/asset-form';
import { renewalBand } from '@/lib/superior/health';
import { deleteAsset } from './actions';
export default async function Assets({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}) {
  const {supabase}=await requireOwner();const {id}=await params;if(!entityId.safeParse(id).success) notFound();
  const project=await supabase.from('superior_projects').select('name').eq('id',id).maybeSingle();if(project.error) throw new Error('Unable to load project.');if(!project.data) notFound();
  const page=pageNumber((await searchParams).page);
  const assets=await supabase.from('superior_assets').select('*',{count:'exact'}).eq('project_id',id).order('environment').order('name').order('id').range((page-1)*50,page*50-1);
  const costs=await supabase.rpc('superior_asset_costs',{p_project:id});
  if(costs.error) throw new Error('Unable to load asset costs.');
  if(assets.error) throw new Error('Unable to load assets.');
  const checks=assets.data.length ? await supabase.from('superior_latest_checks').select('*').in('asset_id',assets.data.map(a=>a.id)).limit(50) : {data:[],error:null};
  if(checks.error) throw new Error('Unable to load availability checks.');
  const latest=new Map<string,NonNullable<typeof checks.data>[number]>();for(const check of checks.data??[]) if(!latest.has(check.asset_id)) latest.set(check.asset_id,check);
  return <div className="space-y-8"><WorkspaceNav /><a href={`/superior/projects/${id}`} className="underline">{project.data.name}</a><h1 className="text-3xl">Infrastructure</h1>
    <Panel title="Recorded monthly costs"><div className="flex flex-wrap gap-6">{costs.data.map(total=><p key={total.currency}>{total.currency} {Number(total.total).toLocaleString('en-GB',{maximumFractionDigits:2})}</p>)}{!costs.data.length && <p>No assets registered.</p>}</div></Panel>
    <p className="text-sm text-[var(--s-muted)]">Scheduled checks run daily at 06:00 East Africa time, in batches of 24 starting with the least recently checked assets. Only enabled public HTTPS destinations are checked.</p>
    <div className="grid gap-5 lg:grid-cols-2">{assets.data.map(asset=>{const alert=renewalBand(asset.renews_on);const check=latest.get(asset.id);return <Panel key={asset.id} title={asset.name}><p className="text-sm text-[var(--s-muted)]">{asset.kind} · {asset.environment}</p>{asset.url && <p className="my-3 break-all text-sm">{asset.url}</p>}{alert && <p className="my-3 rounded-lg border border-amber-600 p-3 text-sm">{alert.label}: {asset.renews_on}</p>}{asset.check_enabled && <p className="my-3 text-sm">{check ? `${check.ok?'Expected response':'Check failed'} · ${check.status_code??check.detail??'No response'} · ${check.latency_ms??0} ms · ${new Date(check.checked_at).toLocaleString('en-GB',{timeZone:'Africa/Kampala'})}` : 'No check recorded yet.'}</p>}
      {asset.env_names.length>0 && <details className="my-4"><summary>Environment checklist</summary><ul className="mt-3 space-y-2">{asset.env_names.map(name=><li key={name}><code>{name}</code></li>)}</ul></details>}
      {asset.runbook && <details className="my-4"><summary>Runbook</summary><p className="mt-3 whitespace-pre-wrap text-sm">{asset.runbook}</p></details>}
      <details className="my-4"><summary>Edit asset</summary><div className="mt-4"><AssetForm projectId={id} asset={asset} /></div></details>
      <details><summary>Remove asset</summary><form action={deleteAsset} className="mt-3"><input type="hidden" name="id" value={asset.id} /><button className={buttonClass}>Confirm removal</button></form></details>
    </Panel>;})}</div>
    <nav aria-label="Asset pages" className="flex gap-4">{page>1 && <a href={`?page=${page-1}`} className="underline">Previous</a>}{(assets.count??0)>page*50 && <a href={`?page=${page+1}`} className="underline">Next</a>}</nav>
    <Panel title="Register an asset"><AssetForm projectId={id} /></Panel>
  </div>;
}
