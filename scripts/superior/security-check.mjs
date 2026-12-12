import './env.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const names=['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ACCESS_TOKEN','CRON_SECRET','GITHUB_WEBHOOK_SECRET','ANTHROPIC_API_KEY','SUPERIOR_TOKEN_CODEX','SUPERIOR_TOKEN_COPILOT','ghpat'];
const secrets=names.filter(name=>process.env[name]?.length>=16).map(name=>[name,process.env[name]]);
const files=[];function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(entry.name.endsWith('.js'))files.push(file);}}
walk('.next/static');
for(const file of files){const content=fs.readFileSync(file,'utf8');for(const [name,value] of secrets)if(content.includes(value))throw new Error(`Private variable ${name} appeared in a public bundle; value withheld.`);}
execFileSync('git',['check-ignore','--quiet','.env.local']);
console.log(`PASS: ${files.length} public JavaScript files contain none of the configured private credential values; .env.local is ignored.`);
