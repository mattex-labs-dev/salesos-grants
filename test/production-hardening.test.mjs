/** Regression coverage for production-boundary validation and probes. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { createServer } from '../lib/api/server.js';

let server;
let port;
let runtimeDir;

function request(method, route, body, targetPort = port) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port: targetPort,
      path: route,
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

before(async () => {
  runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-hardening-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = runtimeDir;
  server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
  fs.rmSync(runtimeDir, { recursive: true, force: true });
});

test('production hardening: liveness stays green while readiness reflects dependencies', async () => {
  const live = await request('GET', '/health/live');
  assert.equal(live.status, 200);
  assert.equal(JSON.parse(live.body).probe, 'liveness');

  const ready = await request('GET', '/health/ready');
  assert.equal(ready.status, 200);
  assert.equal(JSON.parse(ready.body).probe, 'readiness');
});

test('production hardening: now requires a real ISO timestamp with an explicit timezone', async () => {
  for (const invalidNow of [
    'not-a-timestamp',
    '2026-09-04T12:00:00',
    '2026-02-30T12:00:00Z',
    '',
  ]) {
    const response = await request('GET', `/v1/reminders?now=${encodeURIComponent(invalidNow)}`);
    assert.equal(response.status, 400, JSON.stringify(invalidNow));
    assert.match(JSON.parse(response.body).error, /valid ISO timestamp/);
  }

  const valid = await request('GET', `/v1/freshness?now=${encodeURIComponent('2026-09-04T12:00:00+02:00')}`);
  assert.equal(valid.status, 200);
  assert.equal(JSON.parse(valid.body).now, '2026-09-04T10:00:00.000Z', 'offset timestamps normalize to the same instant');
});

test('production hardening: stateful API traffic has a bounded local request budget', async () => {
  const limited = createServer({ rateLimitPerMinute: 1 });
  await new Promise((resolve) => limited.listen(0, '127.0.0.1', resolve));
  const limitedPort = limited.address().port;
  try {
    assert.equal((await request('GET', '/v1/stats', undefined, limitedPort)).status, 200);
    const blocked = await request('GET', '/v1/stats', undefined, limitedPort);
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers['retry-after']);
  } finally {
    await new Promise((resolve) => limited.close(resolve));
  }
});

test('production hardening: webhook URLs are fully parsed before persistence', async () => {
  for (const url of ['https://', 'https://user:password@example.test/hook', 'https:// example.test/hook']) {
    const response = await request('POST', '/v1/webhooks', { url });
    assert.equal(response.status, 400, url);
  }
  const accepted = await request('POST', '/v1/webhooks', { url: 'https://example.test/hook' });
  assert.equal(accepted.status, 201);
});

test('production hardening: application mutations reject invalid values instead of defaulting them', async () => {
  for (const body of [
    { companyId: 'example-sme', grantId: 'eurostars', status: 'not-a-status' },
    { companyId: 'example-sme', grantId: 'eurostars', requestedSEK: -1 },
    { companyId: 'example-sme', grantId: 'eurostars', checklist: [{ id: 'x', done: 'yes' }] },
  ]) {
    const response = await request('POST', '/v1/applications', body);
    assert.equal(response.status, 400, JSON.stringify(body));
  }
});
