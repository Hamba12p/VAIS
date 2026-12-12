import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import vm from 'node:vm';

async function walk(dir) {
  const result = [];
  for (const name of await readdir(dir)) {
    const path = join(dir, name);
    if ((await stat(path)).isDirectory()) result.push(...await walk(path));
    else if (name.endsWith('_client-reference-manifest.js')) result.push(path);
  }
  return result;
}
const manifests = await walk('.next/server/app/(superior)');
if (!manifests.length) throw new Error('Build Superior before checking its bundle budget.');
const build = JSON.parse(await readFile('.next/build-manifest.json', 'utf8'));
if (!build.rootMainFiles?.length) throw new Error('Missing shared runtime chunks.');
let failed = false;
for (const file of manifests) {
  const sandbox = { globalThis: {} };
  vm.runInNewContext(await readFile(file, 'utf8'), sandbox, { timeout: 1000 });
  const manifest = Object.values(sandbox.globalThis.__RSC_MANIFEST ?? {})[0];
  if (!manifest) throw new Error('Unknown Next.js client manifest format.');
  const chunks = new Set([...build.rootMainFiles, ...Object.values(manifest.entryJSFiles ?? {}).flat()]);
  if (!chunks.size) throw new Error('No initial client chunks found; refusing a false zero-byte pass.');
  const forbidden = Object.keys(manifest.clientModules ?? {}).filter(name => /components[\\/](three|home|layout)[\\/]|framer-motion|@react-three|spline/i.test(name));
  if (forbidden.length) { console.error(`${file}: forbidden marketing client imports: ${forbidden.join(', ')}`); failed = true; }
  let bytes = 0;
  for (const chunk of chunks) bytes += gzipSync(await readFile(join('.next', chunk.replace(/^\/?_next\//, '')))).length;
  const kb = bytes / 1024;
  console.log(`${file}: ${kb.toFixed(2)} KiB gzip initial JS (${chunks.size} chunks, includes framework runtime).`);
  // The owner removed the size limit on 2026-12-11. Continue reporting sizes.
}
if (failed) process.exitCode = 1;
