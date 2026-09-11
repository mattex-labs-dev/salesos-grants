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
import { loadGrants, getGrant } from '../lib/catalog.js';
import { orchestrate } from '../lib/agents.js';
import { matchGrants, matchGrant } from '../lib/engine/match.js';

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
  // DK partner satisfies the ÖKS partner rule via countIn; region in the fixture satisfies both VGR vouchers (T-019).
  assert.equal(byId['interreg-oks'].status, 'eligible');
  assert.equal(byId['vgr-digitaliseringscheck'].status, 'eligible');
  assert.equal(byId['vgr-internationaliseringscheck'].status, 'eligible');
  assert.equal(byId['vinnova-test-demo-smf-2026'].status, 'eligible');
});

test('unknown key figures -> needs-review (synthetic minimal profile)', () => {
  const minimalCo = { id: 'minimal', name: 'Minimal Co', country: 'SE' };
  const minResult = matchGrants(minimalCo, grants, 'sv', NOW);
  const minById = Object.fromEntries(minResult.matches.map((m) => [m.grantId, m]));
  assert.equal(minById['vinnova-innovativa-startups-2026'].status, 'needs-review');
  assert.equal(minById['eic-accelerator'].status, 'needs-review');
  assert.equal(minById['vinnova-test-demo-smf-2026'].status, 'needs-review');
  assert.equal(minById['energimyndigheten-cetpartnership-2026'].status, 'needs-review');
  // T-019: missing region is a hard unknown for VGR vouchers, not a silent pass.
  assert.equal(minById['vgr-digitaliseringscheck'].status, 'needs-review');
  assert.equal(minById['vgr-digitaliseringscheck'].ruleOutcomes.find((o) => o.ruleId === 'vgdc-region').status, 'unknown');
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
  assert.equal(bigById['vinnova-test-demo-smf-2026'].status, 'ineligible');
  // eic: trl 7 passes the hard rule, but 500 employees fails the soft SME rule -> conditional
  assert.equal(bigById['eic-accelerator'].status, 'conditional');
  // en recommendation must contain the English conditional string (holds before and after R-5)
  assert.ok(bigById['eic-accelerator'].recommendation.en.includes('Apply after adjusting:'), 'recommendation.en should be English');
});

// =======================================================================
// T-006 corrected probes P-1 … P-5 (binding spec in TASKS.md, 2026-09-05).
// Profiles below are synthetic placeholders shaped like the engagement
// profile's rule-relevant fields (no real customer data — T-008 rule).
// =======================================================================

const SE_ONLY = [
  'vinnova-innovativa-startups-2026', 'vinnova-test-demo-smf-2026',
  'vinnova-avancerad-digitalisering', 'vinnova-planning-grant',
  'energimyndigheten-cetpartnership-2026', 'vgr-digitaliseringscheck',
  'vgr-internationaliseringscheck', 'eruf-regionala-projekt',
  'fou-avdrag', 'almi-finansiering',
];

// Proxy for the real engagement profile's rule-relevant fields (country SE,
// region Västra Götaland, consortiumSize 4, partners PL/LT/LV, no employees/revenue/trl known).
const consortiumCo = {
  id: 'consortium-co', name: 'Consortium Co', country: 'SE', region: 'Västra Götaland',
  consortiumSize: 4, partnersCountries: ['PL', 'LT', 'LV'],
};

test('P-1 (R-1): boolean eq — true fails (conditional), false passes, undefined/0-coercion unknown', () => {
  const startups = getGrant(grants, 'vinnova-innovativa-startups-2026');
  // foundedYear 2023 supplied so the T-007 company-age rule (is-company-age, hard) evaluates
  const base = { id: 'p1', name: 'P1 Co', country: 'SE', employees: 5, revenue: 1000000, foundedYear: 2023 };
  const outcome = (extra) => {
    const m = matchGrant(startups, { ...base, ...extra }, 'sv', NOW);
    return { status: m.status, rule: m.ruleOutcomes.find((o) => o.ruleId === 'is-no-profit').status };
  };
  assert.deepEqual(outcome({ distributedProfits: true }), { status: 'conditional', rule: 'fail' });
  assert.deepEqual(outcome({ distributedProfits: false }), { status: 'eligible', rule: 'pass' });
  assert.equal(outcome({}).rule, 'unknown');
  // no coercion: numeric 0 must NOT satisfy a boolean rule (spec §1)
  assert.equal(outcome({ distributedProfits: 0 }).rule, 'unknown');
  // T-007 / HD-005 row 1c: company-age rule (hard) — missing year -> unknown, too old -> ineligible
  const age = (p) => matchGrant(startups, p, 'sv', NOW).ruleOutcomes.find((o) => o.ruleId === 'is-company-age').status;
  assert.equal(age({ id: 'p1b', name: 'P1b', country: 'SE', employees: 5, revenue: 1000000 }), 'unknown');
  assert.equal(age({ ...base }), 'pass');
  assert.equal(matchGrant(startups, { ...base, foundedYear: 2010, distributedProfits: false }, 'sv', NOW).status, 'ineligible');
});

test('P-2/T-019: geography enforced; VGR region eq pass/fail/unknown', () => {
  const dk = matchGrants({ id: 'dk', name: 'DK Co', country: 'DK', employees: 3, revenue: 1000000 }, grants, 'sv', NOW);
  const by = Object.fromEntries(dk.matches.map((m) => [m.grantId, m]));
  for (const id of SE_ONLY) {
    assert.equal(by[id].status, 'ineligible', id);
    assert.equal(by[id].ruleOutcomes.find((o) => o.ruleId === 'geography').status, 'fail', `${id} geo flagged`);
  }
  assert.equal(by['eurostars'].ruleOutcomes.find((o) => o.ruleId === 'geography').status, 'pass'); // DK ∈ EU
  assert.equal(by['interreg-oks'].ruleOutcomes.find((o) => o.ruleId === 'geography').status, 'pass'); // DK ∈ ÖKS
  // missing country -> geo unknown (needs-review), never a fail
  const nc = matchGrants({ id: 'nc', name: 'NoCountry Co' }, grants, 'sv', NOW);
  assert.ok(nc.matches.every((m) => m.ruleOutcomes.find((o) => o.ruleId === 'geography').status === 'unknown'));
  assert.ok(nc.matches.every((m) => m.status !== 'ineligible'));

  // T-019: region is a strict scalar string eq. It is separate from the country geography rule.
  const vgrIds = ['vgr-digitaliseringscheck', 'vgr-internationaliseringscheck'];
  for (const id of vgrIds) {
    const grant = getGrant(grants, id);
    const pass = matchGrant(grant, { id: 'vg', name: 'VG Co', country: 'SE', region: 'Västra Götaland', employees: 8, revenue: 4000000 }, 'sv', NOW);
    assert.equal(pass.ruleOutcomes.find((o) => o.ruleId.endsWith('-region')).status, 'pass', `${id} region pass`);
    assert.equal(pass.status, 'eligible', `${id} region pass status`);

    const fail = matchGrant(grant, { id: 'sthlm', name: 'Stockholm Co', country: 'SE', region: 'Stockholm', employees: 8, revenue: 4000000 }, 'sv', NOW);
    assert.equal(fail.ruleOutcomes.find((o) => o.ruleId.endsWith('-region')).status, 'fail', `${id} region fail`);
    assert.equal(fail.status, 'ineligible', `${id} region fail status`);

    const missing = matchGrant(grant, { id: 'missing-region', name: 'No Region Co', country: 'SE', employees: 8, revenue: 4000000 }, 'sv', NOW);
    assert.equal(missing.ruleOutcomes.find((o) => o.ruleId.endsWith('-region')).status, 'unknown', `${id} region unknown`);
    assert.equal(missing.status, 'needs-review', `${id} region unknown status`);

    // HD-005 Q6: exclusion is not a rule; it is a catalog notice only.
    assert.ok(!pass.ruleOutcomes.some((o) => /göteborg|gothenburg/i.test(`${o.ruleId} ${o.label.sv} ${o.label.en}`)));
    assert.match(grant.watchFor.sv, /Notis \(HD-005 Q6/);
    assert.match(grant.watchFor.sv, /exkluderar inte Göteborg/);
  }
});

test('P-3 (R-3): countIn partner rules — PL/LT/LV fails ÖKS, passes Eurostars (right reason), Horizon stays eligible', () => {
  const oks = matchGrant(getGrant(grants, 'interreg-oks'), consortiumCo, 'sv', NOW);
  assert.equal(oks.ruleOutcomes.find((o) => o.ruleId === 'oks-partners').status, 'fail');
  assert.equal(oks.status, 'ineligible');

  const es = matchGrant(getGrant(grants, 'eurostars'), consortiumCo, 'sv', NOW);
  assert.equal(es.ruleOutcomes.find((o) => o.ruleId === 'es-consortium').status, 'pass'); // PL/LT/LV ∈ EUROSTARS
  assert.equal(es.status, 'eligible');

  const he = matchGrant(getGrant(grants, 'horizon-europe'), consortiumCo, 'sv', NOW);
  assert.equal(he.ruleOutcomes.find((o) => o.ruleId === 'he-consortium-countries').status, 'pass'); // 3 distinct ∈ EU∪HE_ASSOC
  assert.equal(he.status, 'eligible');

  const cet = matchGrant(getGrant(grants, 'energimyndigheten-cetpartnership-2026'), consortiumCo, 'sv', NOW);
  assert.equal(cet.ruleOutcomes.find((o) => o.ruleId === 'cet-partner-countries').status, 'pass'); // 3 foreign countries ≥ 2
  assert.equal(cet.status, 'eligible');

  // counter-case: a partner only in the applicant's own country never counts
  const domesticOnly = matchGrant(getGrant(grants, 'interreg-oks'),
    { ...consortiumCo, partnersCountries: ['SE'] }, 'sv', NOW);
  assert.equal(domesticOnly.ruleOutcomes.find((o) => o.ruleId === 'oks-partners').status, 'fail');
  // and a single qualifying partner passes for an SE applicant
  const dkPartner = matchGrant(getGrant(grants, 'interreg-oks'),
    { ...consortiumCo, partnersCountries: ['DK'] }, 'sv', NOW);
  assert.equal(dkPartner.ruleOutcomes.find((o) => o.ruleId === 'oks-partners').status, 'pass');
});

test('P-4 (R-5): recommendation is bilingual — sv and en each in their own language', () => {
  const eligible = matchGrant(getGrant(grants, 'eurostars'), consortiumCo, 'sv', NOW);
  assert.notEqual(eligible.recommendation.sv, eligible.recommendation.en);
  assert.ok(eligible.recommendation.sv.includes('Sök – kraven är uppfyllda.'), eligible.recommendation.sv);
  assert.ok(eligible.recommendation.en.includes('Apply – all requirements are met.'), eligible.recommendation.en);
  // same when the request was made in English
  const enView = matchGrant(getGrant(grants, 'eurostars'), consortiumCo, 'en', NOW);
  assert.ok(enView.recommendation.sv.includes('Sök – kraven är uppfyllda.'));
  assert.ok(enView.recommendation.en.includes('Apply – all requirements are met.'));
});

test('P-5/T-021: consortiumCo ranking keeps corrected expectations with new sourced entries', () => {
  const r = matchGrants(consortiumCo, grants, 'sv', NOW);
  const hist = {};
  for (const m of r.matches) hist[m.status] = (hist[m.status] ?? 0) + 1;
  // T-021 adds one eligible CET entry (partners in PL/LT/LV satisfy the hard rule)
  // and one needs-review Vinnova test/demo entry (employees are unknown in this sparse proxy).
  // T-024 adds the four DK/NO/FI Nordic rows and T-036 two more (NO IPN, FI BF R&D)
  // — all six are geography-ineligible for this SE company.
  assert.deepEqual(hist, { eligible: 12, 'needs-review': 3, ineligible: 7 });
  assert.equal(r.matches.find((m) => m.grantId === 'interreg-oks').status, 'ineligible');
  assert.deepEqual(
    r.matches.filter((m) => m.status === 'needs-review').map((m) => m.grantId).sort(),
    ['eic-accelerator', 'vinnova-innovativa-startups-2026', 'vinnova-test-demo-smf-2026'],
  );
});

test('R-4: unknownSoftRules counts unknown soft rules (status semantics unchanged)', () => {
  const es = matchGrant(getGrant(grants, 'eurostars'), consortiumCo, 'sv', NOW);
  assert.equal(es.unknownSoftRules, 2); // es-smesize + es-smebudget (employees unknown)
  assert.equal(es.status, 'eligible');
  const complete = matchGrant(getGrant(grants, 'eurostars'), exampleSme, 'sv', NOW);
  assert.equal(complete.unknownSoftRules, 0);
});

/* --- T-038: closed application windows must not be sold as actionable --- */

// 2026-09-11, after `vinnova-test-demo-smf-2026` closed (2026-09-08) and
// `eurostars` closed (2026-09-10). `vinnova-innovativa-startups-2026` opens
// later (2026-10-12) and `vgr-digitaliseringscheck` is rolling (open).
const LATE = new Date('2026-09-11T12:00:00Z');
const late = matchGrants(exampleSme, grants, 'sv', LATE);
const lateById = Object.fromEntries(late.matches.map((m) => [m.grantId, m]));

test('T-038: a closed window never reads as "apply"', () => {
  const closed = lateById['vinnova-test-demo-smf-2026'];
  assert.equal(closed.status, 'eligible', 'eligibility itself is unchanged');
  assert.equal(closed.urgency.windowOpen, false);
  assert.ok(
    !closed.recommendation.sv.includes('Sök – kraven är uppfyllda.'),
    closed.recommendation.sv,
  );
  assert.match(closed.recommendation.sv, /ansökningsfönstret är stängt/);
  assert.match(closed.recommendation.en, /application window is closed/);
});

test('T-038: an upcoming window says prepare, not apply', () => {
  const upcoming = lateById['vinnova-innovativa-startups-2026'];
  assert.equal(upcoming.urgency.windowOpen, false);
  assert.match(upcoming.recommendation.sv, /Förbered ansökan/);
  assert.match(upcoming.recommendation.en, /Prepare the application/);
});

test('T-038: an open window still says apply', () => {
  const open = lateById['vgr-digitaliseringscheck'];
  assert.equal(open.urgency.windowOpen, true);
  assert.ok(open.recommendation.sv.includes('Sök – kraven är uppfyllda.'));
});

test('T-038: closed windows sort below open and upcoming ones within a status', () => {
  const eligible = late.matches.filter((m) => m.status === 'eligible');
  const rank = (m) => (m.urgency.windowOpen ? 0 : m.grantId === 'vinnova-innovativa-startups-2026' ? 1 : 2);
  const ranks = eligible.map(rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  const firstClosed = eligible.findIndex((m) => rank(m) === 2);
  assert.ok(firstClosed > 0, 'at least one open entry exists');
  assert.ok(
    eligible.slice(0, firstClosed).every((m) => rank(m) < 2),
    'no closed window precedes an actionable one',
  );
  // The concrete business case: the call that closed on 2026-09-08 must not be
  // the first thing a consultant sees above rolling, submittable calls.
  assert.ok(
    eligible.findIndex((m) => m.grantId === 'vgr-digitaliseringscheck')
      < eligible.findIndex((m) => m.grantId === 'vinnova-test-demo-smf-2026'),
  );
});

test('T-038: next-actions never propose drafting or tracking a closed call', () => {
  const actions = orchestrate(exampleSme, grants, 'sv', LATE).next;
  const hrefs = actions.map((a) => a.href).join(' ');
  assert.ok(!hrefs.includes('vinnova-test-demo-smf-2026'), hrefs);
  assert.ok(!hrefs.includes('eurostars'), hrefs);
  const draft = actions.find((a) => a.agent === 'draft');
  assert.ok(draft, 'an actionable draft suggestion still exists');
  assert.match(draft.href, /^#\/draft\//);
});

test('T-038: open entries keep phase-then-score order; upcoming ones are demoted last', () => {
  // Regression guard: on 2026-09-04 nothing in the catalog had closed yet, so
  // ordering among open entries must remain status -> phase -> score.
  const openView = matchGrants(exampleSme, grants, 'sv', NOW);
  const notOpen = openView.matches.filter((m) => !m.urgency.windowOpen);
  assert.deepEqual(notOpen.map((m) => m.grantId), ['vinnova-innovativa-startups-2026']);
  const eligible = openView.matches.filter((m) => m.status === 'eligible');
  assert.equal(eligible[eligible.length - 1].grantId, 'vinnova-innovativa-startups-2026');
  const openEligible = eligible.filter((m) => m.urgency.windowOpen);
  const keys = openEligible.map((m) => `${m.phase}-${1000 - m.score}`);
  assert.deepEqual(keys, [...keys].sort(), 'open eligible ordering is phase-then-score');
});
