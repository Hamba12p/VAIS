import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { digest,ignored } from './store.mjs';
import { normaliseRemote,repoFingerprint,redactValue,redactSecrets } from './shared.mjs';
import { collectContext } from './context.mjs';
export function git(root,args) {
  try {return execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false','-c','log.showSignature=false',...args],{cwd:root,encoding:'utf8',timeout:10000,maxBuffer:131072,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}
}
function readBounded(file,max=65536) {
  try {const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()) return null;const fd=fs.openSync(file,'r');try{const bytes=Buffer.alloc(Math.min(stat.size,max));const size=fs.readSync(fd,bytes,0,bytes.length,0);return bytes.subarray(0,size).toString('utf8');}finally{fs.closeSync(fd);}}catch{return null;}
}
const clip=(value,max)=>Array.from(value??'').slice(0,max).join('');
export function snapshot(root,base=null) {
  const head=git(root,['rev-parse','--verify','HEAD']);
  const status=git(root,['status','--porcelain=v1','--untracked-files=normal','--ignore-submodules=all']);
  const count=head?git(root,['rev-list','--count','HEAD']):'0';
  const diff=git(root,['diff','--no-ext-diff','--no-textconv','--ignore-submodules=all','--stat',...(head?['HEAD']:[])]);
  const commits=base&&/^[a-f0-9]{40,64}$/i.test(base)&&head?git(root,['log','--format=%H','--max-count=100',`${base}..HEAD`]):null;
  return {head,branch:git(root,['branch','--show-current'])||'detached',changed_files:status===null?null:status?status.split('\n').length:0,diff_stat:diff===null?null:clip(redactSecrets(diff),4000),commit_count:count!==null&&/^\d+$/.test(count)?Number(count):null,commits_since_start:commits===null?null:commits.split('\n').filter(Boolean)};
}
export function captureRepository(cwd,{context=true}={}) {
  if (/(?:^|[\\/])\.(?:codex|copilot|superior)(?:[\\/]|$)/i.test(cwd)) return null;
  const root=git(cwd,['rev-parse','--show-toplevel']);if(!root||ignored(root)) return null;
  const real=fs.realpathSync(root);const pathHash=digest(process.platform==='win32'?real.toLowerCase():real);
  const origin=git(root,['remote','get-url','origin']);
  if(origin===null){const remotes=git(root,['remote']);if(remotes===null||remotes.split('\n').includes('origin'))return null;}
  const remote=normaliseRemote(origin??'');
  const aliases=(git(root,['remote'])??'').split('\n').filter(Boolean).slice(0,12);
  const remotes=aliases.flatMap(name=>{const value=git(root,['remote','get-url',name]);if(!value)return [];try{return [{name:clip(name,200),remote:normaliseRemote(value)}];}catch{return [];}});
  const roots=git(root,['rev-list','--max-parents=0','--max-count=1','HEAD']);
  const rootCommit=roots&&/^[a-f0-9]{40,64}$/i.test(roots)?roots.toLowerCase():null;
  const names=fs.readdirSync(root);const errors=[];let truncated=false;let dependencies=[];
  const manifest=readBounded(path.join(root,'package.json'));
  if(manifest) {try{const json=JSON.parse(manifest);dependencies=[...new Set([...Object.keys(json.dependencies??{}),...Object.keys(json.devDependencies??{})])].slice(0,200);}catch{errors.push('package.json unavailable within the read limit');}}
  const readmeName=names.find(n=>/^readme(?:\.(md|txt|rst))?$/i.test(n));const readme=clip(readmeName?readBounded(path.join(root,readmeName)):null,1500);
  const tree=[];const excluded=new Set(['.git','node_modules','.next','dist','build','coverage','.venv','venv','.superior','.tmp','.pnpm-store','.agents','.codex','.copilot']);
  const walk=(dir,depth)=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {if(excluded.has(entry.name)||entry.isSymbolicLink())continue;if(tree.length>=100){truncated=true;break;}const file=path.join(dir,entry.name);tree.push(clip(path.relative(root,file).replaceAll('\\','/'),240));if(entry.isDirectory()&&depth<2) {try{walk(file,depth+1);}catch{}}}};
  walk(root,1);
  const envNames=new Set();for(const name of names.filter(n=>/^\.env(?:\.[A-Za-z0-9_-]+)*\.(example|sample)$|^\.env\.(example|sample)$/i.test(n)).slice(0,10)) {
    const text=readBounded(path.join(root,name));if(text) for(const line of text.split(/\r?\n/)) {const match=/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);if(match)envNames.add(match[1]);}
  }
  const ciDir=path.join(root,'.github','workflows');let ci=[];try{if(!fs.lstatSync(ciDir).isSymbolicLink())ci=fs.readdirSync(ciDir).filter(n=>/\.ya?ml$/i.test(n)).slice(0,100).map(n=>`.github/workflows/${n}`);}catch{}
  const deploy=names.filter(n=>/^(vercel\.json|netlify\.toml|Dockerfile|docker-compose\.ya?ml|compose\.ya?ml|fly\.toml|wrangler\.(toml|jsonc?))$/i.test(n)).slice(0,30);
  const current=snapshot(root);const {commits_since_start,...gitFacts}=current;
  // Failed Git reads must not invent an unborn or remote-less repository identity.
  if(current.head&&!rootCommit)return null;
  if(!current.head){
    try{execFileSync('git',['rev-parse','--verify','--quiet','HEAD'],{cwd:root,timeout:10000,windowsHide:true,stdio:'ignore'});return null;}
    catch(error){if(error.status!==1)return null;}
  }
  if(gitFacts.commit_count===null)errors.push('Commit count unavailable');
  if(gitFacts.changed_files===null)errors.push('Git status unavailable');
  let facts=redactValue({observed_at:new Date().toISOString(),readme,dependencies,tree,ci_files:ci,deploy_files:deploy,env_names:[...envNames].sort().slice(0,200),git:gitFacts,remotes,truncated,errors});
  if(context) facts.context=collectContext(real,current.head);
  while(Buffer.byteLength(JSON.stringify(facts))>48000 && facts.tree.length){facts.tree.pop();facts.truncated=true;}
  if(Buffer.byteLength(JSON.stringify(facts))>50000) throw new Error('Repository facts exceed the capture limit');
  return {root:real,repo:{name:clip(path.basename(real),100),root_commit_sha:rootCommit,remote,local_path_hash:pathHash},branch:current.branch,fingerprint:repoFingerprint(rootCommit,remote,pathHash),facts};
}
