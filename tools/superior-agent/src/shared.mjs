import { createHash } from 'node:crypto';
const patterns = [
  // Match the database guard even when a credential-shaped marker is embedded in a longer string.
  /(?:sb_secret_[A-Za-z0-9_-]{16,}|github_pat_[A-Za-z0-9_]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,})/g,
  /\b(?:https?|postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?):\/\/[^\s/@]+:[^\s/@]+@[^\s]+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sb_secret_|github_pat_|gh[pousr]_|sk-(?:ant-|proj-)?|sk_(?:live|test)_)[A-Za-z0-9_-]{16,}/g,
  /\bAKIA[A-Z0-9]{16}\b/g,
  /\bspr_(?:codex|copilot)_[A-Za-z0-9_-]{32,}/g,
  /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g,
  /\b(?:password|api[_-]?key|client[_-]?secret|access[_-]?token|service[_-]?role[_-]?key)\s*[:=]\s*["']?[^\s"',;]{8,}/gi,
  /\b(?:[A-Z][A-Z0-9_]*_)?(?:SECRET|TOKEN|PASSWORD|KEY)(?:_[A-Z0-9_]+)?\s*=\s*["']?[^\s"',;]{8,}/g,
  /[?&](?:token|api[_-]?key|access[_-]?token|password|secret|signature|sig)=[^&#\s"']+/gi,
];
/** @param {string} text */
export function redactSecrets(text) { return patterns.reduce((value, pattern) => value.replace(pattern, '[REDACTED]'), text); }
/** @param {unknown} value */
export function assertNoSecrets(value) {
  /** @param {unknown} entry @param {number} depth */
  const visit = (entry, depth) => {
    if (depth > 16) throw new Error('Content exceeds the nesting limit.');
    if (typeof entry === 'string' && entry.includes('\u0000')) throw new Error('Null characters are not accepted.');
    if (typeof entry === 'string' && redactSecrets(entry) !== entry) throw new Error('Credential-like content rejected.');
    if (Array.isArray(entry)) entry.forEach(item => visit(item, depth + 1));
    else if (entry && typeof entry === 'object') for (const [key, item] of Object.entries(entry)) { visit(key, depth + 1); visit(item, depth + 1); }
  };
  visit(value, 0);
}
/** @param {unknown} value @param {number} depth @returns {unknown} */
export function redactValue(value, depth = 0) {
  if (depth > 16) return '[TRUNCATED]';
  if (typeof value === 'string') return redactSecrets(value).replaceAll('\u0000', '');
  if (Array.isArray(value)) return value.map(item => redactValue(item, depth + 1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [redactSecrets(key), redactValue(item, depth + 1)]));
  return value;
}
/** @param {string} value */
export function normaliseRemote(value) {
  const trimmed = value.trim(); if (!trimmed) return '';
  if (/^(?:[A-Za-z]:[\\/]|\/|file:\/\/)/.test(trimmed)) {
    const path = trimmed.replaceAll('\\', '/'); const canonical = /^(?:[A-Za-z]:|file:\/\/\/[A-Za-z]:)/.test(path) ? path.toLowerCase() : path;
    return `local/${createHash('sha256').update(canonical).digest('hex')}`;
  }
  const scp = /^(?:[^@/]+@)?([^/:]+):(.+)$/.exec(trimmed);
  const url = new URL(scp && !trimmed.includes('://') ? `ssh://${scp[1]}/${scp[2]}` : trimmed.includes('://') ? trimmed : `https://${trimmed}`);
  if (!['ssh:', 'git:', 'http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported repository remote.');
  const host = url.hostname.toLowerCase(); let path = url.pathname.replace(/\/+$/, '').replace(/\.git$/i, '');
  if (host === 'github.com') path = path.toLowerCase();
  const port = (url.protocol === 'ssh:' && url.port === '22') || (url.protocol === 'git:' && url.port === '9418') ? '' : url.port;
  return `${host}${port ? `:${port}` : ''}${path}`;
}
/** @param {string|null} root @param {string} remote @param {string} pathHash */
export function repoFingerprint(root, remote, pathHash) {
  return createHash('sha256').update(root ? `${root.toLowerCase()}\n${normaliseRemote(remote)}` : `unborn\n${pathHash}`).digest('hex');
}
/** @param {unknown} value @returns {string} */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
