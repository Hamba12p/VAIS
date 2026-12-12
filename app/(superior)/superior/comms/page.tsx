import { requireOwner } from '@/lib/superior/auth';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { Panel } from '@/components/superior/ui';
import { localDay } from '@/lib/superior/presentation';
import { closeFollowup } from './actions';
export default async function Comms() {
  const {supabase}=await requireOwner();const [messages,reports]=await Promise.all([supabase.from('superior_messages').select('id,subject,follow_up_on,project_id').eq('awaiting_reply',true).lte('follow_up_on',localDay()).order('follow_up_on').limit(100),supabase.from('superior_reports').select('id,title,created_at').is('approved_at',null).order('created_at',{ascending:false}).limit(50)]);if(messages.error||reports.error)throw new Error('Communications unavailable.');
  return <div className="space-y-6"><WorkspaceNav/><h1 className="text-4xl">Communications</h1><a className="underline" href="/superior/clients">Clients and contacts</a><Panel title="Follow-ups due">{!messages.data.length&&<p>No follow-ups due.</p>}{messages.data.map(m=><div key={m.id} className="flex flex-wrap justify-between gap-3 py-3"><a href={`/superior/messages/${m.id}`} className="underline">{m.subject} · {m.follow_up_on}</a><form action={closeFollowup}><input type="hidden" name="id" value={m.id}/><button className="min-h-11 underline">Close follow-up</button></form></div>)}</Panel><Panel title="Reports awaiting approval">{!reports.data.length&&<p>No report drafts awaiting approval.</p>}<ul>{reports.data.map(r=><li key={r.id} className="py-2"><a className="underline" href={`/superior/reports/${r.id}`}>{r.title}</a></li>)}</ul></Panel></div>;
}
