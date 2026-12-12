import { createHmac,timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { redactValue } from './secrets';
export function validGithubSignature(bytes:Uint8Array,signature:string|null,secret:string|undefined) {
  if(!secret||!/^sha256=[a-f0-9]{64}$/.test(signature??''))return false;
  return timingSafeEqual(Buffer.from(signature!.slice(7),'hex'),createHmac('sha256',secret).update(bytes).digest());
}
const sha=z.string().regex(/^[a-f0-9]{40,64}$/i);
const repository=z.object({full_name:z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),html_url:z.string().url()});
const base=z.object({repository});
export function githubEvent(kind:string,value:unknown) {
  const root=base.parse(value);const remote=`github.com/${root.repository.full_name.toLowerCase()}`;
  if(new URL(root.repository.html_url).hostname!=='github.com')throw new Error('Unsupported GitHub host');
  let summary:string;let data:Record<string,unknown>;
  if(kind==='push') {
    const event=base.extend({ref:z.string().max(500),after:sha,before:sha,deleted:z.boolean().optional(),size:z.number().int().optional()}).parse(value);
    summary=`GitHub push to ${event.ref}`;data={head:event.after,before:event.before,ref:event.ref,deleted:event.deleted??false};
  }else if(kind==='pull_request') {
    const event=base.extend({action:z.string().max(100),number:z.number().int().positive(),pull_request:z.object({title:z.string().max(1000),merged:z.boolean().nullable(),head:z.object({sha}),html_url:z.string().url()})}).parse(value);
    summary=`Pull request #${event.number}: ${event.action}`;data={number:event.number,action:event.action,title:event.pull_request.title,head:event.pull_request.head.sha,merged:event.pull_request.merged,url:event.pull_request.html_url};
  }else if(kind==='workflow_run'||kind==='check_run') {
    const run=z.object({id:z.number().int().positive(),head_sha:sha,status:z.string().max(100),conclusion:z.string().max(100).nullable(),html_url:z.string().url(),name:z.string().max(300)});
    const event=base.extend({action:z.string().max(100),[kind]:run}).parse(value);const result=run.parse(event[kind]);
    summary=`GitHub ${kind==='workflow_run'?'workflow':'check'} ${result.name}: ${result.conclusion??result.status}`;
    data={head:result.head_sha,run_id:result.id,name:result.name,status:result.status,conclusion:result.conclusion,url:result.html_url};
  }else return null;
  return {remote,kind:`github.${kind}`,summary:summary.slice(0,1000),data:redactValue({...data,remote})};
}
