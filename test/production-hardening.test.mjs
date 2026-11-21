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
    {
      companyId: 'example-sme',
      grantId: 'eurostars',
      checklist: [
        { id: 'dup', done: false, label: { sv: 'Ett', en: 'One' } },
        { id: 'dup', done: true, label: { sv: 'Två', en: 'Two' } },
      ],
    },
  ]) {
    const response = await request('POST', '/v1/applications', body);
    assert.equal(response.status, 400, JSON.stringify(body));
  }
});

test('production hardening: POST /v1/companies enforces URL-safe slug ids and ISO country codes (never 500)', async () => {
  for (const badBody of [
    { id: 'acme corp', name: 'Acme', country: 'SE' },
    { id: 'acme/sub', name: 'Acme', country: 'SE' },
    { id: 'acme"; filename="evil.exe', name: 'Acme', country: 'SE' },
    { id: 'acme\r\nX-Injected: 1', name: 'Acme', country: 'SE' },
    { id: 'a'.repeat(129), name: 'Acme', country: 'SE' },
    { id: 'acme-lower-country', name: 'Acme', country: 'se' },
    { id: 'acme-blank-name', name: '   ', country: 'SE' },
  ]) {
    const res = await request('POST', '/v1/companies', badBody);
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(badBody)}, got ${res.status}`);
  }

  const valid = await request('POST', '/v1/companies', { id: 'acme_clean-01', name: 'Acme Clean AB', country: 'SE' });
  assert.equal(valid.status, 201);
  const report = await request('GET', '/v1/report?companyId=acme_clean-01');
  assert.equal(report.status, 200);
  assert.equal(report.headers['content-disposition'], 'attachment; filename="acme_clean-01-strategy.md"');
});

test('production hardening: clearing optional profile and pipeline fields with null preserves unknown-never-silent-pass', async () => {
  const created = await request('PUT', '/v1/companies/null-clear-co', {
    name: 'Null Clear AB',
    country: 'SE',
    employees: 12,
    revenue: 10_000_000,
    balanceTotal: 8_000_000,
    distributedProfits: false,
    region: 'Västra Götaland',
    markets: ['SE', 'EU'],
    budget: { totalSEK: 1_000_000, requestedSEK: 400_000 },
  });
  assert.equal(created.status, 200);

  const cleared = await request('PUT', '/v1/companies/null-clear-co', {
    employees: null,
    revenue: null,
    balanceTotal: null,
    distributedProfits: null,
    region: null,
    markets: null,
    budget: { requestedSEK: null },
  });
  assert.equal(cleared.status, 200);
  const reloaded = JSON.parse((await request('GET', '/v1/companies/null-clear-co')).body);
  for (const field of ['employees', 'revenue', 'balanceTotal', 'distributedProfits', 'region', 'markets']) {
    assert.equal(field in reloaded, false, `${field} must be omitted when cleared with null`);
  }
  assert.deepEqual(reloaded.budget, { totalSEK: 1_000_000 }, 'sibling budget fields stay intact when one field is cleared');

  // Core invariant: cleared revenue/balanceTotal must evaluate as unknown (never 0 SEK).
  const matched = JSON.parse((await request('GET', '/v1/match?companyId=null-clear-co')).body);
  const startupGrant = matched.matches.find((m) => m.grantId === 'vinnova-innovativa-startups-2026');
  assert.ok(startupGrant, 'vinnova-innovativa-startups-2026 match row present');
  const revOrBalanceRule = startupGrant.ruleOutcomes.find((o) => o.ruleId === 'is-size');
  assert.ok(revOrBalanceRule, 'vinnova-innovativa-startups-2026 checks is-size (derived.revenueOrBalance)');
  assert.equal(revOrBalanceRule.status, 'unknown', 'cleared revenue/balanceTotal must be unknown, never pass as 0');
  const employeesRule = startupGrant.ruleOutcomes.find((o) => o.ruleId === 'is-employees');
  assert.ok(employeesRule, 'vinnova-innovativa-startups-2026 checks is-employees');
  assert.equal(employeesRule.status, 'unknown', 'cleared employees must evaluate as unknown');
  assert.equal(startupGrant.status, 'needs-review', 'unknown hard rules yield needs-review, never eligible');

  // Clearing requestedSEK and notes on an application via null removes those fields.
  const appRes = await request('POST', '/v1/applications', {
    companyId: 'null-clear-co',
    grantId: 'eurostars',
    requestedSEK: 250_000,
    notes: 'Initial note',
  });
  assert.equal(appRes.status, 201);
  const appId = JSON.parse(appRes.body).id;
  const patched = await request('PATCH', `/v1/applications/${appId}`, {
    requestedSEK: null,
    notes: null,
  });
  assert.equal(patched.status, 200);
  const patchedBody = JSON.parse(patched.body);
  assert.equal('requestedSEK' in patchedBody, false);
  assert.equal('notes' in patchedBody, false);
});

test('production hardening: static serving normalizes SALESOS_GRANTS_WEB_DIR, blocks symlink escapes, and supports HEAD', async () => {
  const webFixture = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-web-hardening-'));
  const outsideFile = path.join(runtimeDir, 'secret-outside.txt');
  fs.writeFileSync(outsideFile, 'do-not-serve', 'utf8');
  fs.writeFileSync(path.join(webFixture, 'index.html'), '<!doctype html><title>ok</title>', 'utf8');
  fs.symlinkSync(outsideFile, path.join(webFixture, 'escape.txt'));

  const prevWebDir = process.env.SALESOS_GRANTS_WEB_DIR;
  // Trailing separator previously broke startsWith(root + path.sep) on every asset.
  process.env.SALESOS_GRANTS_WEB_DIR = `${webFixture}${path.sep}`;
  const staticServer = createServer();
  await new Promise((resolve) => staticServer.listen(0, '127.0.0.1', resolve));
  const staticPort = staticServer.address().port;
  try {
    const getIndex = await request('GET', '/', undefined, staticPort);
    assert.equal(getIndex.status, 200);
    assert.match(getIndex.body, /<title>ok<\/title>/);

    const headIndex = await request('HEAD', '/', undefined, staticPort);
    assert.equal(headIndex.status, 200);
    assert.equal(headIndex.body, '', 'HEAD must not stream response body bytes');
    assert.equal(Number(headIndex.headers['content-length']) > 0, true);
    assert.ok(headIndex.headers['content-security-policy'], 'HEAD carries CSP');

    const symlinkAttempt = await request('GET', '/escape.txt', undefined, staticPort);
    assert.equal(symlinkAttempt.status, 404, 'symlink escaping webRoot must never be served');
  } finally {
    if (prevWebDir === undefined) delete process.env.SALESOS_GRANTS_WEB_DIR;
    else process.env.SALESOS_GRANTS_WEB_DIR = prevWebDir;
    await new Promise((resolve) => staticServer.close(resolve));
    fs.rmSync(webFixture, { recursive: true, force: true });
  }
});

