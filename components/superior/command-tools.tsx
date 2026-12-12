"use client";
import { useEffect, useRef, useState } from 'react';
import { saveItem } from '@/app/(superior)/superior/actions';
import { buttonClass, fieldClass } from './ui';
type Result = { id: string; title: string; href: string; kind: string };
export function CommandTools({ projects }: { projects: { id: string; name: string }[] }) {
  const searchDialog = useRef<HTMLDialogElement>(null);
  const captureDialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState('Type to search projects and items.');
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchDialog.current?.showModal(); }
      const target = event.target as HTMLElement;
      const editor = target.closest('input,textarea,select,[contenteditable=true]');
      const editing = Boolean(editor?.getClientRects().length);
      const modalOpen = Boolean(document.querySelector('dialog[open]'));
      if (event.key.toLowerCase() === 'c' && !event.ctrlKey && !event.metaKey && !event.altKey && !editing && !modalOpen) { event.preventDefault(); captureDialog.current?.showModal(); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    if (query.trim().length < 2) { setResults([]); setStatus('Enter at least two characters.'); return; }
    const timer = setTimeout(async () => {
      setStatus('Searching…');
      try {
        const response = await fetch(`/api/superior/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Search unavailable');
        const data = await response.json() as Result[];
        setResults(data); setStatus(data.length ? `${data.length} results` : 'No matching projects or items.');
      } catch { if (!controller.signal.aborted) { setResults([]); setStatus('Search failed. Try again.'); } }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  const dialogClass = 'superior m-auto w-[min(36rem,calc(100%_-_2rem))] rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-6 text-[var(--s-text)] backdrop:bg-black/60';
  return <div className="flex flex-wrap gap-3">
    <button onClick={() => searchDialog.current?.showModal()} className="min-h-11 rounded-lg border border-[var(--s-border)] px-4 text-sm" aria-keyshortcuts="Control+k Meta+k">Search <kbd className="ml-3 text-xs">Ctrl K</kbd></button>
    <button onClick={() => captureDialog.current?.showModal()} className={buttonClass} aria-keyshortcuts="c">Quick capture <kbd className="ml-3 text-xs">C</kbd></button>
    <dialog ref={searchDialog} className={dialogClass} aria-labelledby="search-title">
      <div className="mb-5 flex items-center justify-between"><h2 id="search-title">Search workspace</h2><button onClick={() => searchDialog.current?.close()} className="min-h-11 px-3" aria-label="Close search">Close</button></div>
      <label>Search text<input autoFocus className={fieldClass} value={query} onChange={e => setQuery(e.target.value)} maxLength={120} type="search" /></label>
      <p role="status" className="my-4 text-sm text-[var(--s-muted)]">{status}</p>
      <ul className="max-h-80 overflow-y-auto">{results.map(result => <li key={`${result.kind}-${result.id}`}><a href={result.href} className="block rounded-lg p-3 hover:bg-[var(--s-bg)]"><span className="block">{result.title}</span><span className="text-xs text-[var(--s-muted)]">{result.kind}</span></a></li>)}</ul>
    </dialog>
    <dialog ref={captureDialog} className={dialogClass} aria-labelledby="capture-title">
      <div className="mb-5 flex items-center justify-between"><h2 id="capture-title">Quick capture</h2><button onClick={() => captureDialog.current?.close()} className="min-h-11 px-3" aria-label="Close quick capture">Close</button></div>
      {projects.length ? <form action={async form => { captureDialog.current?.close(); await saveItem(form); }} className="space-y-4">
        <label className="block">Title<input autoFocus name="title" required maxLength={300} className={fieldClass} /></label>
        <label className="block">Recent project<select name="project_id" required className={fieldClass}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="block">Kind<select name="kind" className={fieldClass}>{['task','milestone','bug','risk','decision','idea'].map(k => <option key={k}>{k}</option>)}</select></label>
        <input type="hidden" name="description" value="" /><input type="hidden" name="status" value="backlog" /><input type="hidden" name="starts_on" value="" /><input type="hidden" name="due_on" value="" /><input type="hidden" name="weight" value="1" />
        <button className={buttonClass}>Save item</button>
      </form> : <p><a href="/superior/projects/new" className="underline">Create a project</a> before capturing an item.</p>}
    </dialog>
  </div>;
}
