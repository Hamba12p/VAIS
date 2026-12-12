#!/usr/bin/env node
import { tick } from '../src/sentinel.mjs';
const once=process.argv.includes('--once');
let stopping=false;process.on('SIGINT',()=>{stopping=true;});process.on('SIGTERM',()=>{stopping=true;});
do {
  try {const result=await tick();if(once)process.stdout.write(JSON.stringify(result)+'\n');}
  catch {process.stderr.write('Superior sentinel could not complete this cycle. It will retry.\n');if(once)process.exitCode=1;}
  if(!once&&!stopping)await new Promise(resolve=>setTimeout(resolve,30000));
}while(!once&&!stopping);
