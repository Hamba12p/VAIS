import './env.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const origin='https://vais-six.vercel.app';
const envFile=path.resolve('.env.local');const existing=fs.readFileSync(envFile,'utf8');
fs.writeFileSync(envFile,/^SUPERIOR_URL=.*$/m.test(existing)?existing.replace(/^SUPERIOR_URL=.*$/m,`SUPERIOR_URL=${origin}`):`${existing.trimEnd()}\nSUPERIOR_URL=${origin}\n`);process.env.SUPERIOR_URL=origin;
const globalRoot=path.join(process.env.APPDATA,'npm','node_modules','vercel');const packageJson=JSON.parse(fs.readFileSync(path.join(globalRoot,'package.json'),'utf8'));const executable=path.join(globalRoot,typeof packageJson.bin==='string'?packageJson.bin:packageJson.bin.vercel);
const names=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','OWNER_UID','SUPABASE_SERVICE_ROLE_KEY','SUPERIOR_URL','CRON_SECRET','GITHUB_WEBHOOK_SECRET'];
for(const name of names) {
  const value=process.env[name];if(!value)throw new Error(`Missing runtime configuration: ${name}`);
  const result=spawnSync(process.execPath,[executable,'env','add',name,'--environment','production','--force','--yes',name.startsWith('NEXT_PUBLIC_')||['OWNER_UID','SUPERIOR_URL'].includes(name)?'--no-sensitive':'--sensitive'],{input:value,encoding:'utf8',windowsHide:true,timeout:60000});
  if(result.status!==0)throw new Error(`Vercel runtime configuration failed for ${name}; output withheld to protect credentials.`);
  console.log(`Configured production ${name}; value hidden.`);
}
