import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const files = (await readdir('tests/superior')).filter(name=>name.endsWith('.test.ts')).sort().map(name=>`tests/superior/${name}`);
if (!files.length) throw new Error('No Superior tests found.');
const result = spawnSync(process.execPath,['node_modules/tsx/dist/cli.mjs','--test','--test-concurrency=1',...files],{stdio:'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
