import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { readJson,writeJson } from './store.mjs';
export function hookDefinitions(nodePath=process.execPath,hookPath=fileURLToPath(new URL('../bin/superior-hook.mjs',import.meta.url))) {
  const command=operation=>`superior-hook ${operation} --agent codex`;
  const codex={description:'Superior private project telemetry. No prompts or transcripts are collected.',hooks:{
    SessionStart:[{hooks:[{type:'command',command:command('start'),timeout:20,additionalContextLimit:4000,statusMessage:'Loading Superior project context'}]}],
    Stop:[{hooks:[{type:'command',command:command('stop'),timeout:20}]}],
    SessionEnd:[{hooks:[{type:'command',command:command('end'),timeout:3}]}],
    PostToolUse:[{hooks:[{type:'command',command:command('tool'),timeout:3}]}],
  }};
  const direct=operation=>({type:'command',exec:nodePath,args:[hookPath,operation,'--agent','copilot'],timeoutSec:operation==='end'?1:20});
  const copilot={version:1,hooks:{sessionStart:[direct('start')],agentStop:[direct('stop')],sessionEnd:[direct('end')],postToolUse:[direct('tool')]}};
  return {codex,copilot};
}
export function installHooks({codexRoot=process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),copilotRoot=process.env.COPILOT_HOME||path.join(os.homedir(),'.copilot'),nodePath,hookPath}={}) {
  const definitions=hookDefinitions(nodePath,hookPath);const codexFile=path.join(codexRoot,'hooks.json');
  const previous=readJson(codexFile,{hooks:{}});if(!previous.hooks||typeof previous.hooks!=='object')throw new Error('Existing Codex hooks have an unsupported shape');
  if(fs.existsSync(codexFile))fs.copyFileSync(codexFile,`${codexFile}.superior-backup-${Date.now()}`);
  for(const [event,groups] of Object.entries(definitions.codex.hooks)) {
    const existing=previous.hooks[event]??[];if(!Array.isArray(existing))throw new Error('Existing hook event is not an array');
    const cleaned=existing.map(group=>({...group,hooks:(group.hooks??[]).filter(handler=>!/^superior-hook\s/.test(handler.command??''))})).filter(group=>group.hooks.length);
    previous.hooks[event]=[...cleaned,...groups];
  }
  writeJson(codexFile,previous);
  const copilotFile=path.join(copilotRoot,'hooks','superior.json');
  if(fs.existsSync(copilotFile))fs.copyFileSync(copilotFile,`${copilotFile}.backup-${Date.now()}`);
  writeJson(copilotFile,definitions.copilot);
  return {codexFile,copilotFile,codexTrust:'Review and trust these exact hooks with /hooks. Trust controls are not bypassed.'};
}
