'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

export function WorkspaceRefresh({ snapshotAt }: { snapshotAt: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [automatic, setAutomatic] = useState(false);
  useEffect(() => {
    if (!automatic) return;
    const timer = setInterval(() => {
      if (document.hidden || pending || document.querySelector('dialog[open]') || document.activeElement?.closest('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]')) return;
      startTransition(() => router.refresh());
    }, 60000);
    return () => clearInterval(timer);
  }, [automatic, pending, router]);
  return <div className="s-refresh no-print">
    <p role="status" className="text-xs text-[var(--s-muted)]">{pending ? 'Refreshing workspace…' : <>Snapshot <time dateTime={snapshotAt}>{new Date(snapshotAt).toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit', second: '2-digit' })} EAT</time></>}</p>
    <button type="button" className="s-button-secondary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? 'Refreshing…' : 'Refresh data'}</button>
    <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={automatic} onChange={event => setAutomatic(event.target.checked)} />Auto-refresh every minute</label>
  </div>;
}
