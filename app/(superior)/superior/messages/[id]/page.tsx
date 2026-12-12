import { notFound } from 'next/navigation';
import { requireOwner } from '@/lib/superior/auth';
import { entityId } from '@/lib/superior/forms';
import { WorkspaceNav } from '@/components/superior/workspace-nav';
import { DocumentEditor } from '@/components/superior/document-editor';
import { DocumentControls } from '@/components/superior/document-controls';
import { SafeDocument } from '@/components/superior/safe-document';
export default async function Message({params}:{params:Promise<{id:string}>}) {
  const {supabase}=await requireOwner();const {id}=await params;if(!entityId.safeParse(id).success)notFound();const message=await supabase.from('superior_messages').select('*').eq('id',id).maybeSingle();if(message.error)throw new Error('Message unavailable.');if(!message.data)notFound();const data=message.data;
  const client=data.client_id?await supabase.from('superior_clients').select('email,phone').eq('id',data.client_id).maybeSingle():null;if(client?.error)throw new Error('Recipient unavailable.');
  return <div className="space-y-6"><div className="no-print"><WorkspaceNav/><a className="underline" href={`/superior/projects/${data.project_id}/comms`}>Back to communications</a></div><h1 className="text-3xl">{data.subject}</h1><p className="no-print text-sm">{data.direction}. Opening a draft does not send it or mark it as sent. Record outgoing messages after sending.</p><DocumentControls body={data.body} subject={data.subject} email={client?.data?.email} phone={client?.data?.phone}/><details className="no-print"><summary className="cursor-pointer">Edit message</summary><DocumentEditor id={id} title={data.subject} body={data.body} projectId={data.project_id} kind="message" clientId={data.client_id} direction={data.direction} awaitingReply={data.awaiting_reply} followUp={data.follow_up_on} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)}/></details><article className="print-document rounded-xl border border-[var(--s-border)] bg-[var(--s-panel)] p-6"><SafeDocument body={data.body}/></article></div>;
}
