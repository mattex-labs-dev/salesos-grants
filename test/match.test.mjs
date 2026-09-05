/** Matching tests (T-002: split of test/smoke.test.mjs into node:test files).
 *  Match content assertions use the synthetic fixture only (T-008).
 *  Deliberately NOT asserted here (see TASKS.md §T-008 "must NOT assert"):
 *  urgency/windowOpen/daysToClose (own file), affarsutvecklingscheckar statuses
 *  (D-11 split pending), followUpQuestions touching is-no-profit (R-1),
 *  sv===en recommendation equality (R-5), scores, and exact grant counts. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGrants } from '../lib/catalog.js';
import { matchGrants } from '../lib/engine/match.js';

const NOW = new Date('2026-09-04T12:00:00Z');
const grants = loadGrants();

const exampleSme = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../data/companies/example-sme.json', import.meta.url)),
    'utf8',
  ),
);

const result = matchGrants(exampleSme, grants, 'sv', NOW);
const byId = Object.fromEntries(result.matches.map((m) => [m.grantId, m]));

// The five binding, TZ-independent status assertions (TASKS.md §T-008, verified 2026-09-05)
const BINDING = [
  ['almi-finansiering', 'eligible'],
  ['eurostars', 'eligible'],
  ['vinnova-avancerad-digitalisering', 'conditional'],
  ['eic-accelerator', 'ineligible'],
  ['horizon-europe', 'ineligible'],
];

test('matches cover the whole catalog', () => {
  assert.equal(result.matches.length, grants.length);
});

for (const [id, want] of BINDING) {
  test(`example-sme: ${id} -> ${want}`, () => {
    assert.equal(byId[id].status, want);
  });
}

test('example-sme: entries with no rules or satisfied soft rules stay eligible', () => {
  assert.equal(byId['fou-avdrag'].status, 'eligible');
  assert.equal(byId['edih-sverige'].status, 'eligible');
  // DK partner satisfies the ÖKS partner rule today (exists); after T-006 via countIn
  assert.equal(byId['interreg-oks'].status, 'eligible');
});

test('unknown key figures -> needs-review (synthetic minimal profile)', () => {
  const minimalCo = { id: 'minimal', name: 'Minimal Co', country: 'SE' };
  const minResult = matchGrants(minimalCo, grants, 'sv', NOW);
  const minById = Object.fromEntries(minResult.matches.map((m) => [m.grantId, m]));
  assert.equal(minById['vinnova-innovativa-startups-2026'].status, 'needs-review');
  assert.equal(minById['eic-accelerator'].status, 'needs-review');
  assert.ok(minResult.followUpQuestions.some((q) => q.sv.includes('FoU')), 'FoU follow-up expected');
  assert.ok(minResult.followUpQuestions.length >= 2, 'expected follow-up questions');
});

test('matches are sorted by status rank', () => {
  const statusOrder = { eligible: 0, conditional: 1, 'needs-review': 2, ineligible: 3 };
  const ranks = result.matches.map((m) => statusOrder[m.status]);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test('big company -> hard fails and soft-fail conditional; english recommendation (R-5-safe)', () => {
  const bigCo = { ...exampleSme, id: 'big', name: 'BigCo', employees: 500, revenue: 500000000, trlEstimate: 7 };
  const bigResult = matchGrants(bigCo, grants, 'en', NOW);
  const bigById = Object.fromEntries(bigResult.matches.map((m) => [m.grantId, m]));
  assert.equal(bigById['vinnova-innovativa-startups-2026'].status, 'ineligible');
  // eic: trl 7 passes the hard rule, but 500 employees fails the soft SME rule -> conditional
  assert.equal(bigById['eic-accelerator'].status, 'conditional');
  // en recommendation must contain the English conditional string (holds before and after R-5)
  assert.ok(bigById['eic-accelerator'].recommendation.en.includes('Apply after adjusting:'), 'recommendation.en should be English');
});
