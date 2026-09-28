/**
 * Unit coverage for the seams extracted from `src/api/server.ts` (CODE-001).
 *
 * The rate limiter and the hot-reloading catalog source used to be closures
 * inside a 1 400-line `createServer`, reachable only through a live HTTP
 * server. Their rules — a fixed window per source address with a bounded
 * bucket map, and "an invalid catalog edit never takes the service down" —
 * are now testable directly, which is the point of the split.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRateLimiter } from '../lib/api/http.js';
import { createCatalogSource } from '../lib/api/catalog-source.js';

const req = (address) => ({ socket: { remoteAddress: address } });

test('the rate limiter budgets each source address separately', () => {
  const limit = createRateLimiter(3);
  for (let i = 0; i < 3; i += 1) {
    assert.equal(limit(req('10.0.0.1')).allowed, true, `request ${i + 1} is inside the budget`);
  }
  const rejected = limit(req('10.0.0.1'));
  assert.equal(rejected.allowed, false, 'the fourth request exceeds a budget of three');
  assert.ok(rejected.retryAfterSeconds >= 1 && rejected.retryAfterSeconds <= 60, 'Retry-After is a usable window');
  assert.equal(limit(req('10.0.0.2')).allowed, true, 'another source has its own budget');
});

test('the window rolls over, so a limited client recovers', () => {
  const limit = createRateLimiter(1, 10_000, 20); // 20 ms window
  assert.equal(limit(req('10.0.0.3')).allowed, true);
  assert.equal(limit(req('10.0.0.3')).allowed, false);
  const start = Date.now();
  while (Date.now() - start < 25) { /* wait out the window without a timer */ }
  assert.equal(limit(req('10.0.0.3')).allowed, true, 'the next window starts fresh');
});

test('a flood of distinct sources cannot grow the bucket map without bound', () => {
  const limit = createRateLimiter(1, 4);
  for (let i = 0; i < 50; i += 1) limit(req(`198.51.100.${i}`));
  // The eviction is FIFO, so the earliest source is gone and gets a fresh
  // budget instead of being remembered forever.
  assert.equal(limit(req('198.51.100.0')).allowed, true);
  // A source still inside the cap keeps its count.
  assert.equal(limit(req('198.51.100.49')).allowed, false, 'a recent source is still tracked');
});

test('a source without a remote address is still budgeted', () => {
  const limit = createRateLimiter(1);
  assert.equal(limit({ socket: {} }).allowed, true);
  assert.equal(limit({ socket: {} }).allowed, false, 'unknown sources share one bucket rather than bypassing the limit');
});

/* ------------------------------------------------------------------ catalog */

function withCatalog(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-catalog-source-'));
  fs.mkdirSync(path.join(dir, 'grants'));
  const previous = process.env.SALESOS_GRANTS_DATA_DIR;
  process.env.SALESOS_GRANTS_DATA_DIR = dir;
  try {
    return fn(dir);
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_DATA_DIR;
    else process.env.SALESOS_GRANTS_DATA_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const GRANT = {
  id: 'test-grant-1',
  provider: 'Testmyndigheten',
  name: { sv: 'Testbidrag', en: 'Test grant' },
  summary: { sv: 'Sammanfattning', en: 'Summary' },
  type: 'national',
  phase: 1,
  url: 'https://example.test/grant',
  fitTags: ['test'],
  geography: ['SE'],
  bestFor: { sv: 'Test', en: 'Test' },
  watchFor: { sv: 'Test', en: 'Test' },
  sources: ['https://example.test/source'],
  checkedOn: '2026-01-01',
  eligibility: [],
};

const write = (dir, file, value) =>
  fs.writeFileSync(path.join(dir, 'grants', file), typeof value === 'string' ? value : JSON.stringify(value));

test('a changed catalog file is picked up without a restart', () => {
  withCatalog((dir) => {
    write(dir, 'a.json', [GRANT]);
    const source = createCatalogSource(1); // 1 ms: every call may check
    assert.equal(source.grants().length, 1);
    assert.equal(source.state(), 'ok');

    write(dir, 'b.json', [{ ...GRANT, id: 'test-grant-2' }]);
    const start = Date.now();
    while (Date.now() - start < 5) { /* pass the refresh interval */ }
    source.refresh();
    assert.equal(source.grants().length, 2, 'the new file is served without a restart');
    assert.equal(source.state(), 'ok');
  });
});

test('an invalid catalog edit keeps the last good catalog and only degrades the state', () => {
  withCatalog((dir) => {
    write(dir, 'a.json', [GRANT]);
    const source = createCatalogSource(1);
    assert.equal(source.grants().length, 1);

    write(dir, 'a.json', '{ not json');
    let start = Date.now();
    while (Date.now() - start < 5) { /* pass the refresh interval */ }
    source.refresh();
    assert.equal(source.state(), 'error', 'the failure is reported');
    assert.equal(source.grants().length, 1, 'but the last good catalog is still served');

    // Recovery: a repaired file must clear the state — the failing signature is
    // consumed, so an already-seen fingerprint cannot make the error stick.
    write(dir, 'a.json', [GRANT, { ...GRANT, id: 'test-grant-3' }]);
    start = Date.now();
    while (Date.now() - start < 5) { /* pass the refresh interval */ }
    source.refresh();
    assert.equal(source.state(), 'ok');
    assert.equal(source.grants().length, 2);
  });
});

test('a refresh interval of 0 pins the catalog to the one loaded at boot', () => {
  withCatalog((dir) => {
    write(dir, 'a.json', [GRANT]);
    const source = createCatalogSource(0);
    write(dir, 'b.json', [{ ...GRANT, id: 'test-grant-4' }]);
    source.refresh();
    assert.equal(source.grants().length, 1, 'the pinned catalog ignores later edits');
  });
});
