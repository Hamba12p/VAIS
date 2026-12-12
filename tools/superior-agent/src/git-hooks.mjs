import fs from 'node:fs';
import path from 'node:path';
import { execFileSync,spawnSync } from 'node:child_process';
import { pathToFileURL,fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { ensureStore,readJson,writeJson,profileRoot } from './store.mjs';
import { heartbeat } from './sentinel.mjs';
const hooks=['applypatch-msg','pre-applypatch','post-applypatch','pre-commit','pre-merge-commit','prepare-commit-msg','commit-msg','post-commit','pre-rebase','post-checkout','post-merge','pre-push','pre-receive','update','proc-receive','post-receive','post-update','reference-transaction','push-to-checkout','pre-auto-gc','post-rewrite','sendemail-validate','fsmonitor-watchman','p4-changelist','p4-prepare-changelist','p4-post-changelist','p4-pre-submit','post-index-change'];
const observed=new Set(['post-commit','post-checkout','post-merge','pre-push']);
export function installGitHooks() {
  const root=ensureStore();const directory=path.join(root,'git-hooks');const stateFile=path.join(root,'git-hooks.json');
  let current=null;try{current=execFileSync('git',['config','--global','--path','--get','core.hooksPath'],{encoding:'utf8',windowsHide:true}).trim();}catch{}
  const existing=readJson(stateFile);
  if(current&&path.resolve(current)===directory&&!existing)throw new Error('Previous Git hook configuration is missing.');
  if(!existing||!current||path.resolve(current)!==directory)writeJson(stateFile,{previous:current});
  fs.mkdirSync(directory,{recursive:true});
  const moduleUrl=pathToFileURL(fileURLToPath(import.meta.url)).href;
  for(const name of hooks)fs.writeFileSync(path.join(directory,name),`#!/usr/bin/env node\nimport(${JSON.stringify(moduleUrl)}).then(m=>m.runGitHook(${JSON.stringify(name)},${JSON.stringify(root)})).catch(()=>{process.exitCode=1;});\n`,{mode:0o755});
  execFileSync('git',['config','--global','core.hooksPath',directory],{windowsHide:true});return directory;
}
export function runGitHook(name,installationRoot=profileRoot()) {
  if(!hooks.includes(name))throw new Error('Unsupported Git hook');
  const settings=readJson(path.join(installationRoot,'git-hooks.json'));if(!settings)throw new Error('Git chain state missing');
  let previous=settings.previous;
  if(!previous){let common;
    try{common=execFileSync('git',['rev-parse','--git-common-dir'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();}catch{common=process.env.GIT_COMMON_DIR||process.env.GIT_DIR;}
    if(!common)throw new Error('Original Git hook directory unavailable');previous=path.resolve(common,'hooks');}
  if(path.resolve(previous)===path.join(installationRoot,'git-hooks'))throw new Error('Recursive Git hook chain');
  if(!fs.existsSync(path.resolve(previous,name))){if(observed.has(name)){try{heartbeat();}catch{}}return;}
  // Preserve the original hook's stdin, stdout, stderr and exit status.
  const stdinHooks=new Set(['pre-push','pre-receive','post-receive','post-rewrite','reference-transaction','proc-receive']);
  let inputFile;
  if(stdinHooks.has(name)) {
    inputFile=path.join(ensureStore(),`git-input-${randomUUID()}.tmp`);const fd=fs.openSync(inputFile,'wx',0o600);
    try {const buffer=Buffer.alloc(65536);let size;while((size=fs.readSync(0,buffer,0,buffer.length,null))>0)fs.writeSync(fd,buffer,0,size);}finally{fs.closeSync(fd);}
  }
  let result;
  try {result=spawnSync('git',['-c',`core.hooksPath=${previous}`,'hook','run','--ignore-missing',...(inputFile?[`--to-stdin=${inputFile}`]:[]),name,'--',...process.argv.slice(2)],{stdio:'inherit',windowsHide:true});}
  finally{if(inputFile)fs.unlinkSync(inputFile);}
  if(observed.has(name)){try{heartbeat();}catch{}}
  process.exitCode=result.status??1;
}
