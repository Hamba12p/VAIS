#!/usr/bin/env node
import { initialize } from '../src/initialize.mjs';
const args=process.argv.slice(2);const option=name=>{const at=args.indexOf(name);return at<0?undefined:args[at+1];};
const roots=args.flatMap((v,i)=>v==='--root'&&args[i+1]?[args[i+1]]:[]);
try{process.stdout.write(JSON.stringify(await initialize({url:option('--url')??process.env.SUPERIOR_URL,roots:roots.length?roots:[process.cwd()],skipTask:args.includes('--skip-task')}),null,2)+'\n');}
catch{process.stderr.write('Superior setup incomplete. Verify SUPERIOR_URL, scoped tokens or provisioning credentials, existing configuration and scheduled-task access. Run superior-doctor for safe diagnostics.\n');process.exitCode=1;}
