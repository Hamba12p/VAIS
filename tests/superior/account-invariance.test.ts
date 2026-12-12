import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attachCodex } from '../../tools/superior-agent/src/attach-codex.mjs';
import { ensureStore,writeJson,profileRoot,tokenFor } from '../../tools/superior-agent/src/store.mjs';
import { repoFingerprint } from '../../tools/superior-agent/src/shared.mjs';
test('separate Codex homes share Superior context without changing account credentials or workspaces',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'superior-accounts-'));const saved=Object.fromEntries(['CODEX_HOME','COPILOT_HOME','SUPERIOR_HOME','SUPERIOR_TOKEN_CODEX'].map(name=>[name,process.env[name]]));
  try {
    process.env.SUPERIOR_HOME=path.join(root,'shared');process.env.COPILOT_HOME=path.join(root,'copilot');process.env.SUPERIOR_TOKEN_CODEX='spr_codex_'+'x'.repeat(43);ensureStore();writeJson(path.join(profileRoot(),'config.json'),{url:'https://example.com'});
    const homes=['account-a','account-b'].map(name=>path.join(root,name));const results=[];
    for(const [index,home] of homes.entries()) {
      fs.mkdirSync(home);const auth=JSON.stringify({fixture:`account-${index}`});fs.writeFileSync(path.join(home,'auth.json'),auth);fs.writeFileSync(path.join(home,'config.toml'),`model = "account-model-${index}"\n`);process.env.CODEX_HOME=home;
      const workspace=path.join(root,`workspace-${index}`);fs.mkdirSync(workspace);results.push(attachCodex(home,workspace));
      assert.equal(fs.readFileSync(path.join(home,'auth.json'),'utf8'),auth);assert.ok(fs.readFileSync(path.join(home,'config.toml'),'utf8').includes(`account-model-${index}`));assert.deepEqual(fs.readdirSync(workspace),[]);assert.equal(tokenFor('codex'),process.env.SUPERIOR_TOKEN_CODEX);
    }
    assert.equal(results[0].sharedProfile,results[1].sharedProfile);assert.equal(repoFingerprint('a'.repeat(40),'git@github.com:Owner/Repo.git','1'.repeat(64)),repoFingerprint('a'.repeat(40),'https://github.com/owner/repo.git','2'.repeat(64)));
    for(const home of homes)assert.ok(fs.readFileSync(path.join(home,'hooks.json'),'utf8').includes('superior-hook start'));
  }finally{for(const [name,value] of Object.entries(saved)){if(value===undefined)delete process.env[name];else process.env[name]=value;}assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('superior-accounts-'));fs.rmSync(root,{recursive:true,force:true});}
});
