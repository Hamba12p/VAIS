import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { adminClient } from './admin';
import { probe } from './uptime';
import { localDay } from './presentation';
import { fridayDrafts } from './reports';
export function validCronToken(header:string|null) {
  const secret=process.env.CRON_SECRET;
  if(!secret || !header?.startsWith('Bearer ')) return false;
  const supplied=Buffer.from(header.slice(7));const expected=Buffer.from(secret);
  return supplied.length===expected.length && timingSafeEqual(supplied,expected);
}
export async function runChecks() {
  const db=adminClient();
  const job=`checks:${process.env.SUPERIOR_JOB_NAMESPACE??'production'}:${localDay()}`;
  const lease=await db.rpc('superior_claim_job',{p_name:job,p_seconds:300});
  if(lease.error) throw new Error('Unable to claim the check job.');
  if(!lease.data) return {checked:0,batchLimit:24,skipped:true};
  let success=false;
  try {
  const assets=await db.from('superior_assets').select('id,url,expected_status').eq('check_enabled',true).order('last_checked_at',{ascending:true,nullsFirst:true}).limit(24);
  if(assets.error) throw new Error('Unable to load the check queue.');
  let completed=0;
  for(let offset=0;offset<assets.data.length;offset+=6) {
    await Promise.all(assets.data.slice(offset,offset+6).map(async asset=>{
      if(!asset.url) return;
      const result=await probe(asset.url,asset.expected_status);
      const saved=await db.from('superior_checks').upsert({asset_id:asset.id,...result},{onConflict:'asset_id,check_slot',ignoreDuplicates:true});
      if(saved.error) throw new Error('Unable to record a check result.');
      const updated=await db.from('superior_assets').update({last_checked_at:new Date().toISOString()}).eq('id',asset.id);
      if(updated.error) throw new Error('Unable to advance the check queue.');
      completed++;
    }));
  }
  const reconciliation=await db.rpc('superior_reconcile',{});
  if(reconciliation.error)throw new Error('Reconciliation could not complete.');
  const drafts=await fridayDrafts(db);
  success=true;
  return {checked:completed,reconciled:reconciliation.data,drafts,batchLimit:24,skipped:false};
  } finally {
    const finished=await db.rpc('superior_finish_job',{p_name:job,p_token:lease.data,p_success:success});
    if(finished.error) throw new Error('Unable to release the check job.');
  }
}
