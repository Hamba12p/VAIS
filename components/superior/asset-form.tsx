import type { Asset } from '@/lib/superior/database.types';
import { saveAsset } from '@/app/(superior)/superior/projects/[id]/assets/actions';
import { fieldClass,buttonClass } from './ui';
export function AssetForm({projectId,asset}:{projectId:string;asset?:Asset}) {
  return <form action={saveAsset} className="grid gap-4 sm:grid-cols-2">
    <input type="hidden" name="project_id" value={projectId} />{asset && <input type="hidden" name="id" value={asset.id} />}
    <label>Name<input name="name" required maxLength={200} defaultValue={asset?.name} className={fieldClass} /></label>
    <label>Kind<select name="kind" defaultValue={asset?.kind??'service'} className={fieldClass}>{['repo','domain','deploy','database','ssl','api','storage','service'].map(k=><option key={k}>{k}</option>)}</select></label>
    <label>Environment<input name="environment" required maxLength={80} defaultValue={asset?.environment??'production'} className={fieldClass} /></label>
    <label>URL<input name="url" type="url" defaultValue={asset?.url??''} maxLength={2048} className={fieldClass} /></label>
    <label>Renewal date<input name="renews_on" type="date" defaultValue={asset?.renews_on??''} className={fieldClass} /></label>
    <label>Monthly cost<input name="monthly_cost" type="number" min="0" max="999999999999" step="0.01" required defaultValue={asset?.monthly_cost??0} className={fieldClass} /></label>
    <label>Currency<input name="currency" required pattern="[A-Za-z]{3}" maxLength={3} defaultValue={asset?.currency??'UGX'} className={fieldClass} /></label>
    <label>Expected HTTP status<input name="expected_status" type="number" min="100" max="599" required defaultValue={asset?.expected_status??200} className={fieldClass} /></label>
    <label className="flex items-center gap-3 sm:col-span-2"><input name="check_enabled" type="checkbox" defaultChecked={asset?.check_enabled} />Enable scheduled HTTPS availability checks</label>
    <p className="text-xs text-[var(--s-muted)] sm:col-span-2">Checks require HTTPS port 443 without credentials or query parameters.</p>
    <label className="sm:col-span-2">Environment variable names<textarea name="env_names" maxLength={10000} defaultValue={asset?.env_names.join('\n')} className={fieldClass} rows={3} /><span className="text-xs text-[var(--s-muted)]">One name per line. Credential values are not accepted.</span></label>
    <label className="sm:col-span-2">Runbook<textarea name="runbook" maxLength={20000} defaultValue={asset?.runbook} className={fieldClass} rows={4} /></label>
    <div><button className={buttonClass}>Save asset</button></div>
  </form>;
}
