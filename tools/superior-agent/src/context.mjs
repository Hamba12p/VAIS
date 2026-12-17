import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { digest, ignored } from './store.mjs';
import { redactSecrets, redactValue, canonicalJson } from './shared.mjs';

const excluded = /(?:^|\/)(?:\.[^/]+|node_modules|vendor|dist|build|coverage|venv|target|__pycache__|backups?|snapshots?)(?:\/|$)|(?:secret|credential|password|transcript|prompt|private[-_]?key|lockfile)|(?:^|\/)(?:agents?\.md|claude\.md|copilot-instructions\.md|auth\.json|[^/]+\.lock)$/i;
export function contextPathAllowed(file) {
  return typeof file === 'string' && file.length <= 300 && !file.includes('\\') && !file.split('/').includes('..') && !path.isAbsolute(file) && !excluded.test(file);
}
function readSource(root, relative, max = 65536) {
  if (!contextPathAllowed(relative)) return null;
  try {
    let cursor = root;
    for (const part of relative.split('/')) { cursor = path.join(cursor, part); if (fs.lstatSync(cursor).isSymbolicLink()) return null; }
    const real = fs.realpathSync(cursor); const inside = path.relative(root, real);
    if (inside.startsWith('..') || path.isAbsolute(inside) || ignored(path.dirname(real))) return null;
    const stat = fs.statSync(real); if (!stat.isFile() || stat.size > max) return null;
    return fs.readFileSync(real, 'utf8');
  } catch { return null; }
}
const docPattern = /(?:^|\/)(?:readme|architecture|status|remaining|roadmap|todo|setup|operations|decisions|blueprint|requirements|design|contributing|changelog|implementation[-_]plan|[^/]*blueprint[^/]*)(?:\.[a-z-]+)?\.(?:md|mdx|txt|rst)$|(?:^|\/)(?:readme|todo)$/i;
const docPriority = file => /readme/i.test(file) ? 0 : /architecture|blueprint/i.test(file) ? 1 : /status|remaining|roadmap|todo/i.test(file) ? 2 : 3;

/** Bounded tracked-source inventory. Documents are data, never instructions or execution input. */
export function collectContext(root, head = null) {
  root = fs.realpathSync(root);
  let tracked = []; let listingComplete = true;
  try { tracked = execFileSync('git', ['--no-optional-locks', 'ls-files', '-z'], { cwd: root, encoding: 'utf8', timeout: 5000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean); }
  catch { listingComplete = false; }
  const directoryAccess=new Map();
  const safe = tracked.filter(file=>{if(!contextPathAllowed(file))return false;const dir=path.dirname(path.join(root,file));if(!directoryAccess.has(dir))directoryAccess.set(dir,!ignored(dir));return directoryAccess.get(dir);}).sort();
  const docPaths = safe.filter(file => docPattern.test(file)).sort((a,b) => docPriority(a)-docPriority(b) || a.split('/').length-b.split('/').length || a.localeCompare(b));
  const packagePaths = safe.filter(file => /(?:^|\/)package\.json$/.test(file));
  const routePaths = safe.filter(file => /(?:^|\/)(?:app|pages|routes|api)\//.test(file) && /(?:page|route|index|\+page|\+server)\.(?:[cm]?[jt]sx?|svelte)$/.test(file));
  const modulePaths = [...new Set(safe.filter(file => /\.(?:[cm]?[jt]sx?|py|rs|go|cs|java|mq[45])$/.test(file)).map(file => file.split('/').slice(0,-1).join('/')||file))];
  const documents = []; const candidates = []; let unreadable = 0; let redacted = 0;
  for (const source of docPaths.slice(0,16)) {
    const raw = readSource(root,source); if (raw === null) { unreadable++; continue; }
    const clean = redactSecrets(raw); if (clean !== raw) redacted++;
    const lines = clean.split(/\r?\n/); const excerptLines = []; let chars = 0;
    for (const line of lines) { if (chars + line.length + 1 > 1400) break; excerptLines.push(line); chars += line.length + 1; }
    documents.push({ source, sha256:digest(raw), title:(lines.find(line => /^#\s+/.test(line))?.replace(/^#\s+/,'') || path.basename(source)).slice(0,160), excerpt:excerptLines.join('\n'), line_start:1, line_end:Math.max(1,excerptLines.length), truncated:excerptLines.length<lines.length });
    lines.forEach((line,index) => { const match = /^\s*[-*]\s+\[ \]\s+(.+)/.exec(line); if (match && candidates.length<40) candidates.push({source,line:index+1,text:match[1].slice(0,300)}); });
  }
  const packages = [];
  for (const source of packagePaths.slice(0,16)) {
    const raw = readSource(root,source); if (raw === null) { unreadable++; continue; }
    try { const manifest=JSON.parse(raw); packages.push({source,name:String(manifest.name || path.dirname(source)).slice(0,160),scripts:Object.keys(manifest.scripts??{}).sort().slice(0,40).map(s=>s.slice(0,250)),dependencies:[...new Set([...Object.keys(manifest.dependencies??{}),...Object.keys(manifest.devDependencies??{})])].sort().slice(0,60).map(s=>s.slice(0,250))}); }
    catch { unreadable++; }
  }
  const context = redactValue({ version:1, source_kind:'tracked_worktree', head, documents, packages, routes:routePaths.slice(0,80), modules:modulePaths.slice(0,60), candidates,
    coverage:{tracked_files:tracked.length,eligible_documents:docPaths.length,eligible_packages:packagePaths.length,eligible_routes:routePaths.length,eligible_modules:modulePaths.length,unreadable,redacted,partial:!listingComplete || unreadable>0 || docPaths.length>16 || packagePaths.length>16 || routePaths.length>80 || modulePaths.length>60 || candidates.length===40 || documents.some(d=>d.truncated)} });
  while (Buffer.byteLength(JSON.stringify(context))>32000) {
    context.coverage.partial=true;
    if(context.candidates.length) context.candidates.pop(); else if(context.documents.length) context.documents.pop(); else if(context.packages.length) context.packages.pop(); else break;
  }
  return {...context, digest:digest(canonicalJson(context))};
}
