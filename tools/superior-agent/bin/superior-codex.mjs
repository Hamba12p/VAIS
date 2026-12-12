#!/usr/bin/env node
import { attachCodex } from '../src/attach-codex.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const args=process.argv.slice(2);
try {
  const result=attachCodex();
  if(args.includes('--attach-only'))process.stdout.write(JSON.stringify(result,null,2)+'\n');
  else {
    // The existing host keeps its selected login; no auth files are read or copied.
    const npmScript=process.env.APPDATA?path.join(process.env.APPDATA,'npm','node_modules','@openai','codex','bin','codex.js'):'';
    const binary=process.env.SUPERIOR_CODEX_BINARY||(npmScript&&fs.existsSync(npmScript)?process.execPath:'codex');
    const commandArgs=!process.env.SUPERIOR_CODEX_BINARY&&binary===process.execPath?[npmScript,...args]:args;
    const child=spawn(binary,commandArgs,{stdio:'inherit',shell:false,windowsHide:false});
    child.on('error',()=>{process.stderr.write('Codex could not start. Set SUPERIOR_CODEX_BINARY to its executable path.\n');process.exitCode=1;});
    child.on('exit',code=>{process.exitCode=code??1;});
  }
}catch{process.stderr.write('Superior attachment failed. Verify the service configuration and existing host configuration with superior-doctor.\n');process.exitCode=1;}
