import { notFound } from 'next/navigation';
import { createHash } from 'node:crypto';
import { adminClient } from '@/lib/superior/admin';
import { SafeDocument } from '@/components/superior/safe-document';
export default async function SharedReport({params}:{params:Promise<{token:string}>}) {
  const {token}=await params;if(!/^[A-Za-z0-9_-]{43}$/.test(token))notFound();
  const result=await adminClient().from('superior_report_shares').select('title,body,created_at,expires_at').eq('token_hash',createHash('sha256').update(token).digest('hex')).is('revoked_at',null).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(result.error)throw new Error('Shared report temporarily unavailable.');if(!result.data)notFound();
  return <article className="print-document mx-auto max-w-3xl space-y-6"><h1 className="text-3xl">{result.data.title}</h1><p className="text-sm text-[var(--s-muted)]">Read-only snapshot · Expires {result.data.expires_at.slice(0,10)}</p><SafeDocument body={result.data.body}/></article>;
}
