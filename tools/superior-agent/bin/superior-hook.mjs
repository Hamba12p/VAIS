#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { config,ensureStore,profileRoot,writeJson } from '../src/store.mjs';
import { start,stop,end,tool } from '../src/hooks.mjs';
import { flush } from '../src/queue.mjs';
const args=process.argv.slice(2);const command=args[0];const at=args.indexOf('--agent');const agent=at>=0?args[at+1]:'codex';
if(!['codex','copilot'].includes(agent)) {process.stderr.write('Unsupported agent.\n');process.exit(1);}
async function input() {
  if(process.stdin.isTTY)return {cwd:process.cwd(),session_id:process.env.SUPERIOR_SESSION_ID??''};
  const chunks=[];let size=0;for await(const part of process.stdin){size+=part.length;if(size<=262144)chunks.push(part);}
  if(size>262144)return null;try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}catch{return null;}
}
try {
  if(command==='pause'||command==='resume') {
    ensureStore();const file=path.join(profileRoot(),'PAUSED');if(command==='pause')fs.writeFileSync(file,'paused',{mode:0o600});else if(fs.existsSync(file))fs.unlinkSync(file);
    process.stdout.write(JSON.stringify({paused:command==='pause'})+'\n');
  } else if(command==='configure') {
    const index=args.indexOf('--url');if(index<0||!args[index+1])throw new Error('URL required');
    const url=new URL(args[index+1]);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw new Error('HTTPS or local HTTP required');
    const root=ensureStore();writeJson(path.join(root,'config.json'),{...(config()??{}),url:url.origin,paused:false,version:1});process.stdout.write('{"configured":true}\n');
  } else if(command==='flush') process.stdout.write(JSON.stringify(await flush())+'\n');
  else if(['start','stop','end','tool'].includes(command)) {
    const event=await input();const result=event?await ({start,stop,end,tool}[command])(event,agent):{};process.stdout.write(JSON.stringify(result)+'\n');
  } else {process.stderr.write('Usage: superior-hook start|stop|end|tool|flush|pause|resume|configure --url ORIGIN [--agent codex|copilot]\n');process.exitCode=1;}
} catch {
  process.stderr.write('Superior telemetry operation did not complete; check configuration and the local queue.\n');
  process.stdout.write('{}\n');
  if(!['start','stop','end','tool'].includes(command))process.exitCode=1;
}
