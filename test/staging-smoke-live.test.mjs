import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { runSmoke, request, PASS_MARKER } from '../scripts/ops/staging-smoke.mjs';

/**
 * The staging smoke tested against a REAL server, not a stub.
 *
 * This matters more than it looks. The stub tests prove the checks reason correctly
 * about responses; only a real instance proves the checks are aimed at routes that
 * exist and answers that this product actually produces. A smoke that asserts on a
 * fictional `/health/live` shape would pass its own unit tests forever while being
 * useless on a host — and the whole point of the tool is that its PASS marker is
 * trusted by `npm run blockers`.
 */

const API_KEY = randomBytes(32).toString('base64url');
const ORIGIN = 'https://grants.salesos.se';
const ENV_KEYS = ['SALESOS_GRANTS_RUNTIME_DIR', 'SALESOS_GRANTS_API_KEY', 'SALESOS_GRANTS_CORS_ORIGIN'];
const ORIGINAL = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
let tmpRoot;
let server;
let baseUrl;

/**
 * The server runs in a CHILD process, not in this one. `spawnSync` blocks the event
 * loop, so an in-process server cannot answer while a subprocess-style test is
 * running — the first version of T-SMOKE-LIVE-5 timed out on every check for
 * exactly that reason. A separate process also makes this a truer smoke: the tool
 * is exercised across a real socket, the way it is used on a host.
 */
before(async () => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-smoke-live-'));
  const serverScript = path.join(tmpRoot, 'server.mjs');
  fs.writeFileSync(
    serverScript,
    [
      `import { createServer } from ${JSON.stringify(path.join(import.meta.dirname, '..', 'lib/api/server.js'))};`,
      `const instance = createServer({ apiKey: ${JSON.stringify(API_KEY)}, corsOrigin: ${JSON.stringify(ORIGIN)} });`,
      "instance.listen(0, '127.0.0.1', () => {",
      '  process.stdout.write(`PORT ${instance.address().port}\\n`);',
      '});',
      'process.on("SIGTERM", () => instance.close(() => process.exit(0)));',
    ].join('\n'),
  );

  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
  server = spawn(process.execPath, [serverScript], { stdio: ['ignore', 'pipe', 'inherit'] });
  baseUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not report a port within 15 s')), 15000);
    server.stdout.on('data', (chunk) => {
      const match = String(chunk).match(/PORT (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    server.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited before listening (code ${code})`));
    });
  });
});

after(async () => {
  if (server) {
    server.kill('SIGTERM');
    await new Promise((resolve) => server.on('exit', resolve));
  }
  for (const key of ENV_KEYS) {
    if (ORIGINAL[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL[key];
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

// T-SMOKE-LIVE-1: the positive case, against the real HTTP surface.
test('T-SMOKE-LIVE-1 every check passes against a real instance, with the key', async () => {
  const report = await runSmoke({ baseUrl, apiKey: API_KEY, expectOrigin: ORIGIN, timeoutMs: 5000 });
  const failed = report.results.filter((r) => !r.ok);
  assert.deepEqual(failed, [], `unexpected failures: ${JSON.stringify(failed, null, 2)}`);
  assert.equal(report.results.length, 9);
  assert.equal(report.ok, true);
});

// T-SMOKE-LIVE-2: the check that would catch a staging deploy with the wrong key.
// Without this, "S-04 passes" could mean "/v1/contract is unauthenticated".
test('T-SMOKE-LIVE-2 the smoke fails when the key it was given is wrong', async () => {
  const report = await runSmoke({ baseUrl, apiKey: randomBytes(32).toString('base64url'), expectOrigin: ORIGIN, timeoutMs: 5000 });
  assert.equal(report.ok, false);
  const s04 = report.results.find((r) => r.id === 'S-04');
  assert.equal(s04.ok, false);
  assert.match(s04.detail, /status 401/);
  // ...and the fail-closed checks still passed, so the failure is specifically the key.
  assert.equal(report.results.find((r) => r.id === 'S-05').ok, true);
});

test('T-SMOKE-LIVE-3 the smoke fails when the deployment serves the wrong origin', async () => {
  const report = await runSmoke({ baseUrl, apiKey: API_KEY, expectOrigin: 'https://wrong.example', timeoutMs: 5000 });
  assert.equal(report.ok, false);
  assert.match(report.results.find((r) => r.id === 'S-08').detail, /expected https:\/\/wrong\.example/);
});

// T-SMOKE-LIVE-4: an unreachable host is a failed check with the reason, not a hang.
test('T-SMOKE-LIVE-4 a closed port fails fast with the transport error', async () => {
  const report = await runSmoke({ baseUrl: 'http://127.0.0.1:1', apiKey: API_KEY, timeoutMs: 500 });
  assert.equal(report.ok, false);
  assert.equal(report.failed, 9);
  assert.match(report.results[0].detail, /ECONNREFUSED|failed/);
});

// T-SMOKE-LIVE-5: the marker the evidence contract trusts must not appear on a
// failing run. This is asserted at the process level, because that is where the
// marker is actually printed.
test('T-SMOKE-LIVE-5 the PASS marker is printed only on success', async () => {
  const { spawnSync } = await import('node:child_process');
  const script = path.join(import.meta.dirname, '..', 'scripts/ops/staging-smoke.mjs');

  const good = spawnSync(process.execPath, [script, '--base-url', baseUrl, '--api-key', API_KEY, '--expect-origin', ORIGIN], {
    encoding: 'utf8',
  });
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, new RegExp(PASS_MARKER));

  const bad = spawnSync(
    process.execPath,
    [script, '--base-url', baseUrl, '--api-key', randomBytes(32).toString('base64url')],
    { encoding: 'utf8' },
  );
  assert.equal(bad.status, 1);
  assert.ok(!bad.stdout.includes(PASS_MARKER), 'a failing smoke printed the pass marker');
  assert.match(bad.stderr, /STAGING_SMOKE_FAIL/);
});

// T-SMOKE-LIVE-6: a plain GET to a real route, to prove the helper itself behaves.
test('T-SMOKE-LIVE-6 the request helper returns headers and body', async () => {
  const res = await request(`${baseUrl}/health/live`, { timeoutMs: 5000 });
  assert.equal(res.status, 200);
  assert.ok(res.headers['content-security-policy']);
  assert.ok(res.body.length > 0);
});
