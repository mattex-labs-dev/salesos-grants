/** T-039: catalog freshness report — deterministic in `now`, process-TZ independent. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrants } from '../lib/catalog.js';
import { ageInDays, catalogFreshness, DEFAULT_STALE_AFTER_DAYS } from '../lib/engine/freshness.js';

const grants = loadGrants();
// 2026-09-11: `vinnova-test-demo-smf-2026` closed 2026-09-08 (recurring false → dead)
// and `eurostars` closed 2026-09-10 (recurring → awaits the next round).
const NOW = new Date('2026-09-11T12:00:00Z');

test('T-039: ageInDays is a whole-day count independent of the process clock', () => {
  assert.equal(ageInDays('2026-09-11', NOW), 0);
  assert.equal(ageInDays('2026-09-08', NOW), 3);
  assert.equal(ageInDays('2026-06-11', NOW), 92);
  assert.ok(Number.isNaN(ageInDays('not-a-date', NOW)), 'unparseable dates are NaN, never 0');
});

test('T-039: a closed one-off call is reported as dead, a closed recurring one is not', () => {
  const report = catalogFreshness(grants, NOW);
  const byId = Object.fromEntries(report.rows.map((r) => [r.grantId, r]));

  assert.ok(byId['vinnova-test-demo-smf-2026'], 'the closed one-off call must be reported');
  assert.equal(byId['vinnova-test-demo-smf-2026'].dead, true);
  assert.equal(byId['vinnova-test-demo-smf-2026'].closesOn, '2026-09-08');
  assert.equal(byId['vinnova-test-demo-smf-2026'].recurring, false);

  assert.ok(byId['eurostars'], 'the closed recurring call must be reported');
  assert.equal(byId['eurostars'].dead, false);
  assert.equal(byId['eurostars'].windowClosed, true);
  assert.equal(byId['eurostars'].recurring, true);

  assert.deepEqual(report.dead.map((r) => r.grantId), ['vinnova-test-demo-smf-2026']);
  assert.deepEqual(report.closed.map((r) => r.grantId), ['vinnova-test-demo-smf-2026', 'eurostars']);
});

test('T-039: open, freshly checked rows are never reported', () => {
  const report = catalogFreshness(grants, NOW);
  assert.deepEqual(report.stale, [], `no row is older than ${DEFAULT_STALE_AFTER_DAYS} days yet`);
  assert.equal(report.grants, grants.length);
  assert.equal(report.healthy + report.rows.length, report.grants);
  const ids = report.rows.map((r) => r.grantId);
  assert.ok(!ids.includes('vgr-digitaliseringscheck'), 'rolling, fresh rows stay out of the report');
  assert.ok(!ids.includes('vinnova-innovativa-startups-2026'), 'a window that opens later is not closed');
});

test('T-039: the threshold is configurable and the summary is bilingual', () => {
  const strict = catalogFreshness(grants, NOW, 3);
  assert.ok(strict.rows.length > 2, 'a 3-day threshold flags most of the catalog');
  assert.match(strict.summary.sv, /behöver granskas/);
  assert.match(strict.summary.en, /need review/);

  const loose = catalogFreshness(grants, NOW, 3650);
  assert.deepEqual(loose.stale, []);
  assert.equal(loose.rows.length, 2, 'only the two closed windows remain');
  assert.equal(loose.staleAfterDays, 3650);
});

test('T-039: rows are ordered worst-first (dead → closed → stale)', () => {
  const strict = catalogFreshness(grants, NOW, 3);
  const rank = (r) => (r.dead ? 0 : r.windowClosed ? 1 : 2);
  const ranks = strict.rows.map(rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test('T-039: the report carries what an operator needs to fix the row', () => {
  const report = catalogFreshness(grants, NOW);
  const row = report.rows.find((r) => r.dead);
  assert.equal(row.provider, 'Vinnova');
  assert.match(row.url, /^https:\/\//);
  assert.ok(row.sources >= 1, 'every row cites at least one source');
  assert.ok(row.name.sv && row.name.en, 'names are bilingual');
});
