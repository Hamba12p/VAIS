#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config,profileRoot,readJson,writeJson,ignored } from '../src/store.mjs';
import { captureRepository } from '../src/facts.mjs';
import { findRepositories } from '../src/sentinel.mjs';
import { enqueue,flush } from '../src/queue.mjs';

const apply=process.argv.includes('--apply');
const roots=process.argv.slice(2).filter(arg=>!arg.startsWith('--'));
const settings=config();
if(!settings||settings.paused)throw new Error('Superior is unavailable or paused. No repositories scanned.');
const scans=(roots.length?roots:settings.roots??[]).slice(0,20).map(root=>findRepositories([root],{maxDepth:6,maxDirectories:12000}));
const discovery={roots:[...new Set(scans.flatMap(s=>s.roots))],visited:scans.reduce((n,s)=>n+s.visited,0),depthLimited:scans.reduce((n,s)=>n+s.depthLimited,0),inaccessible:scans.flatMap(s=>s.inaccessible),truncated:scans.some(s=>s.truncated)||(roots.length?roots:settings.roots??[]).length>20};
const report={observed_at:new Date().toISOString(),mode:apply?'apply':'preview',roots:roots.length?roots:settings.roots??[],discovery,records:[],summary:{scanned:0,queued:0,unchanged:0,accepted:0,duplicates:0,unavailable:0}};
const seen=new Map();
for(const root of discovery.roots.sort((a,b)=>a.length-b.length||a.localeCompare(b))) {
  if(config()?.paused)break;
  let capture;try{capture=captureRepository(root);}catch{}
  if(!capture){report.records.push({root,status:'unavailable'});report.summary.unavailable++;continue;}
  report.summary.scanned++;
  if(seen.has(capture.fingerprint)){report.records.push({root,status:'same_repository',primary:seen.get(capture.fingerprint)});report.summary.duplicates++;continue;}
  seen.set(capture.fingerprint,root);
  const receipt=readJson(path.join(profileRoot(),'cache',`discovery-${capture.fingerprint}.json`));
  const record={root,name:capture.repo.name,fingerprint:capture.fingerprint,remote:capture.repo.remote,documents:capture.facts.context.documents.length,packages:capture.facts.context.packages.length,routes:capture.facts.context.routes.length,candidates:capture.facts.context.candidates.length,partial:capture.facts.context.coverage.partial,status:'preview'};
  if(receipt?.context_digest===capture.facts.context.digest&&receipt.head===capture.facts.git.head){record.status='unchanged';record.project_id=receipt.project_id;report.summary.unchanged++;}
  else if(apply&&!ignored(root)){
    const key=randomUUID();enqueue(settings.discoveryAgent??'codex',null,'discover',{repo:capture.repo,branch:capture.branch,facts:capture.facts,presence:true,host_session_id:'repository-context-sync',idempotency_key:key},key,root);
    record.entry_id=key;record.status='queued';report.summary.queued++;
  }
  report.records.push(record);
  process.stdout.write(JSON.stringify(record)+'\n');
}
if(apply){
  for(let attempt=0;attempt<8;attempt++) {const result=await flush({maxEntries:100,budgetMs:25000,timeoutMs:12000});if(!result.sent||!result.pending)break;}
  for(const record of report.records.filter(r=>r.entry_id)){
    const receipt=readJson(path.join(profileRoot(),'cache',`discovery-${record.fingerprint}.json`));
    if(receipt?.entry_id===record.entry_id){record.status='accepted';record.project_id=receipt.project_id;report.summary.accepted++;report.summary.queued--;}
    else if(fs.existsSync(path.join(profileRoot(),'dead-letter',`${record.entry_id}.jsonl`))){record.status='rejected';}
  }
}
const reportFile=path.join(profileRoot(),apply?'context-sync.json':'context-preview.json');
writeJson(reportFile,report);
process.stdout.write(JSON.stringify({summary:report.summary,report:reportFile,discovery_partial:discovery.truncated,depth_limited:discovery.depthLimited})+'\n');
if(apply&&report.summary.queued)process.exitCode=2;
