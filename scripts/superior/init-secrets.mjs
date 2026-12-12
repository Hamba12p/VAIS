import { readFile,writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const file='.env.local';let content=await readFile(file,'utf8');const created=[];
for(const name of ['CRON_SECRET','GITHUB_WEBHOOK_SECRET']) {
  const pattern=new RegExp(`^${name}=.*$`,'m');
  const existing=content.match(pattern)?.[0].slice(name.length+1).trim();
  if(existing && existing!== '""' && existing!== "''") continue;
  const line=`${name}=${randomBytes(32).toString('hex')}`;
  content=pattern.test(content)?content.replace(pattern,line):`${content.trimEnd()}\n${line}\n`;
  created.push(name);
}
if(created.length) await writeFile(file,content,'utf8');
console.log(`Internal secrets configured: ${created.length?created.join(', '):'existing values retained'}. Values are not printed.`);
