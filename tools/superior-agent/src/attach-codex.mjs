import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { config,ensureStore,readJson,writeJson,profileRoot } from './store.mjs';
import { configureHosts } from './configure-hosts.mjs';
import { installHooks } from './install-hooks.mjs';
export function attachCodex(codexHome=process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),cwd=process.cwd()) {
  const settings=config();if(!settings)throw new Error('Run superior-init first.');
  const target=path.resolve(codexHome);fs.mkdirSync(target,{recursive:true});
  const hosts=configureHosts({url:settings.url,cwd,codexRoot:target,workspaceFiles:false,transport:settings.mcpTransport??'http'});installHooks(hosts);
  const current=readJson(path.join(ensureStore(),'config.json'));
  writeJson(path.join(profileRoot(),'config.json'),{...current,codexHomes:[...new Set([...(current.codexHomes??[]),target])]});
  return {attached:true,sharedProfile:profileRoot(),codexHome:target,authentication:'Unchanged',trust:'Review the exact hooks with /hooks in this Codex home.'};
}
