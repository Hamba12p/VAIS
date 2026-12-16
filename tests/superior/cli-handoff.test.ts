import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gatewaySchemas } from '../../lib/superior/gateway-schema';

test('CLI handoff validates before delivery and closes only the confirmed session', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'superior-cli-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'sessions'));
  const session_id = randomUUID();
  const handoff_id = randomUUID();
  const sessions = [session_id, randomUUID()].map(remoteSessionId => {
    const ref = randomUUID();
    const file = path.join(root, 'sessions', ref + '.json');
    fs.writeFileSync(file, JSON.stringify({ ref, remoteSessionId, agent: 'codex', closed: false }));
    return file;
  });
  const closed = () => sessions.map(file => JSON.parse(fs.readFileSync(file, 'utf8')).closed);
  const requests: unknown[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push(JSON.parse(body).params.arguments);
    const result = requests.length === 1
      ? { isError: true, content: [{ text: 'private gateway details' }] }
      : { content: [{ text: JSON.stringify({ data: { session_id, handoff_id } }) }] };
    res.end(JSON.stringify({ result }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ url: 'http://127.0.0.1:' + address.port }));
  async function close(input: object) {
    const child = spawn(process.execPath, ['tools/superior-agent/bin/superior-tool.mjs', 'end_session'], {
      env: { ...process.env, SUPERIOR_HOME: root, SUPERIOR_TOKEN_CODEX: 'spr_codex_' + 'a'.repeat(43) },
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.stdin.end(JSON.stringify(input));
    const [code] = await once(child, 'close');
    return { code, stdout, stderr };
  }
  const incomplete = { session_id, summary: 'private summary' };
  const invalid = await close(incomplete);
  assert.equal(invalid.code, 1);
  assert.match(invalid.stderr, /next_steps/);
  assert.doesNotMatch(invalid.stderr, /private summary/);
  assert.equal(requests.length, 0);
  const valid = { ...incomplete, next_steps: 'Check the original device' };
  const rejected = await close(valid);
  assert.equal(rejected.code, 1);
  assert.match(rejected.stderr, /gateway rejected/);
  assert.doesNotMatch(rejected.stderr, /private gateway details/);
  assert.deepEqual(closed(), [false, false]);
  const accepted = await close(valid);
  assert.equal(accepted.code, 0, accepted.stderr);
  assert.equal(JSON.parse(accepted.stdout).data.handoff_id, handoff_id);
  assert.equal(requests.length, 2);
  assert.equal(gatewaySchemas.end_session.parse(requests[1]).next_steps, valid.next_steps);
  assert.deepEqual(closed(), [true, false]);
});
