#!/usr/bin/env node
import { doctor } from '../src/doctor.mjs';
try{const result=await doctor({live:!process.argv.includes('--offline')});process.stdout.write(JSON.stringify(result,null,2)+'\n');if(!result.ok)process.exitCode=1;}
catch{process.stderr.write('Superior diagnostics could not read local configuration. No credential values were printed.\n');process.exitCode=1;}
