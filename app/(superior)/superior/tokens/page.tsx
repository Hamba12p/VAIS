import { requireOwner } from '@/lib/superior/auth';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel,buttonClass } from '@/components/superior/ui';
import { TokenForm } from '@/components/superior/token-form';
import { revokeAgentToken } from './actions';
export default async function Tokens() {
  const {supabase,user}=await requireOwner();
  const [tokens,projects]=await Promise.all([
    supabase.from('superior_agent_tokens').select('id,name,actor,scopes,project_ids,revoked_at,expires_at').eq('owner_uid',user.id).order('created_at',{ascending:false}).limit(100),
    supabase.from('superior_projects').select('id,name').order('updated_at',{ascending:false}).limit(100),
  ]);
  if(tokens.error || projects.error) throw new Error('Agent credentials could not be loaded.');
  return <div className="space-y-8"><WorkspaceNav /><h1 className="text-3xl">Agent access</h1><p className="text-sm text-[var(--s-muted)]">MCP endpoint: <code>/api/superior/mcp</code>. Tokens are stored as hashes and cannot verify work or bypass their project scope.</p>
    <Panel title="Create a scoped token"><TokenForm projects={projects.data} /></Panel>
    <Panel title="Issued tokens">{tokens.data.length ? <ul className="divide-y divide-[var(--s-border)]">{tokens.data.map(token=><li key={token.id} className="flex flex-wrap items-center justify-between gap-5 py-4"><div><h3>{token.name}</h3><p className="text-sm text-[var(--s-muted)]">{token.actor} · {token.revoked_at?'Revoked':new Date(token.expires_at)<new Date()?'Expired':'Active'} · Expires {token.expires_at.slice(0,10)}</p><p className="text-xs text-[var(--s-muted)]">{token.project_ids?`${token.project_ids.length} selected projects`:'All projects'} · {token.scopes.join(', ')}</p></div>{!token.revoked_at && <form action={revokeAgentToken}><input type="hidden" name="id" value={token.id} /><button className={buttonClass}>Revoke</button></form>}</li>)}</ul> : <p>No agent tokens issued.</p>}</Panel>
  </div>;
}
