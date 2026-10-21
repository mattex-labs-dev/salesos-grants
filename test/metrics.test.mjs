/** T-046: request metrics — percentiles over a bounded reservoir, no ids in labels. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMetrics, percentile, routeLabel, RESERVOIR_SIZE, MAX_TRACKED_ROUTES } from '../lib/api/metrics.js';

test('T-046: route labels use declared templates and bucket untrusted paths', () => {
  assert.equal(routeLabel('/v1/grants'), '/v1/grants');
  assert.equal(routeLabel('/v1/applications/app-secret-id'), '/v1/applications/*');
  assert.equal(routeLabel('/v1/companies/customer@example.test'), '/v1/companies/*');
  assert.equal(routeLabel('/v1/orchestrate'), '/v1/orchestrate');
  assert.equal(routeLabel('/'), '/');
  assert.equal(routeLabel('/health'), '/health');
  assert.equal(routeLabel('/assets/deep/nested/file.css'), '/assets/*', 'asset paths share a safe bucket');
  assert.equal(routeLabel('/v1/customer@example.test'), '/v1/*', 'unknown API routes never echo their path segment');
  assert.equal(routeLabel('/private/customer@example.test'), '*', 'unknown paths do not carry arbitrary identifiers');
  assert.equal(routeLabel('/v1/grants?companyId=customer@example.test'), '/v1/grants', 'query values are never part of a label');
});

test('T-046: percentiles are taken from the sample set', () => {
  assert.equal(percentile([], 0.95), 0, 'no samples is 0, not NaN');
  assert.equal(percentile([5], 0.95), 5);
  // 1..100 -> p50 is the 50th value, p95 the 95th.
  const samples = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(percentile(samples, 0.5), 50);
  assert.equal(percentile(samples, 0.95), 95);
});

test('T-046: counters, averages and errors are reported per route', () => {
  const metrics = createMetrics();
  metrics.record('/v1/grants', 10, 200);
  metrics.record('/v1/grants', 30, 200);
  metrics.record('/v1/grants', 20, 500);

  const [route] = metrics.snapshot().routes;
  assert.equal(route.route, '/v1/grants');
  assert.equal(route.count, 3);
  assert.equal(route.errorCount, 1, 'only 5xx counts as an error');
  assert.equal(route.avgMs, 20);
  assert.equal(route.maxMs, 30);
  assert.equal(route.p50Ms, 20);
  assert.equal(route.samples, 3);
});

test('T-046: the reservoir is bounded, so a long-lived process stays small', () => {
  const metrics = createMetrics();
  for (let i = 0; i < RESERVOIR_SIZE + 500; i += 1) metrics.record('/v1/grants', i, 200);
  const [route] = metrics.snapshot().routes;
  assert.equal(route.count, RESERVOIR_SIZE + 500, 'the counters keep counting');
  assert.equal(route.samples, RESERVOIR_SIZE, 'but only the newest samples are kept');
  assert.equal(route.p95Ms >= route.p50Ms, true);
});

test('T-046: a flood of unknown paths cannot grow the metrics map', () => {
  const metrics = createMetrics();
  for (let i = 0; i < MAX_TRACKED_ROUTES * 3; i += 1) metrics.record(`/v1/fuzz-${i}`, 1, 404);
  const snapshot = metrics.snapshot();
  assert.equal(
    snapshot.routes.length,
    MAX_TRACKED_ROUTES + 1,
    'the map is capped and the rest is bucketed as *',
  );
  const overflow = snapshot.routes.find((r) => r.route === '*');
  assert.equal(overflow.count, MAX_TRACKED_ROUTES * 2, 'overflowing requests are still counted');
});

test('T-046: an empty server reports zeroes instead of NaN', () => {
  const snapshot = createMetrics().snapshot();
  assert.equal(snapshot.requests, 0);
  assert.equal(snapshot.errors, 0);
  assert.deepEqual(snapshot.routes, []);
  assert.ok(snapshot.uptimeSeconds >= 0);
});

/**
 * The `finish` listener used to be registered after the OPTIONS branch and
 * after the URL parse, so a CORS preflight and a rejected request target
 * finished without ever being measured — the snapshot under-reported exactly
 * the traffic an operator investigates. It is now registered before any early
 * return.
 */
test('a CORS preflight is measured, not silently dropped', async (t) => {
  const { createServer } = await import('../lib/api/server.js');
  const http = await import('node:http');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-metrics-'));
  const previousRuntime = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmp, 'runtime');
  const server = createServer({ host: '127.0.0.1' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const request = (options) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, ...options }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });

  t.after(() => {
    server.close();
    if (previousRuntime === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
    else process.env.SALESOS_GRANTS_RUNTIME_DIR = previousRuntime;
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const preflight = await request({ path: '/v1/grants', method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  const snapshot = JSON.parse((await request({ path: '/v1/metrics', method: 'GET' })).body);
  const grants = snapshot.routes.find((r) => r.route === '/v1/grants');
  assert.ok(grants, 'the preflight is attributed to /v1/grants');
  assert.equal(grants.count, 1, 'the preflight is counted exactly once');
});
