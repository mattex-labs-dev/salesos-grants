/** T-024: first Nordic catalog batch (HD-012 shortlist) as country files. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadGrants,
  listGrantFiles,
  getGrant,
  matchGrant,
  matchGrants,
  computeUrgency,
} from '../lib/index.js';

const NOW = new Date('2026-09-07T12:00:00Z');
const grants = loadGrants();

const dk = getGrant(grants, 'dk-innobooster-2026');
const ik = getGrant(grants, 'no-innovasjonskontrakter-2026');
const sf = getGrant(grants, 'no-skattefunn-2026');
const fi = getGrant(grants, 'fi-sprint-grant-2026');
const ipn = getGrant(grants, 'no-ipn-industri-og-tjenester-2026');
const bf = getGrant(grants, 'fi-bf-rd-smf-2026');

// -------- HD-012 file layout: keep 2026.json, add country files --------

test('T-024: HD-012 country files load beside the unchanged SE/EU file', () => {
  const files = listGrantFiles();
  for (const file of ['2026.json', 'dk-2026.json', 'no-2026.json', 'fi-2026.json']) {
    assert.ok(files.includes(file), `expected ${file} in data/grants/`);
  }
  // loadGrants() validates every row: 16 established + 6 Nordic rows (batch 1 + batch 2).
  assert.ok(grants.length >= 22, `expected >= 22 grants, got ${grants.length}`);
  assert.equal(new Set(grants.map((g) => g.id)).size, grants.length, 'grant ids must stay unique');
  for (const row of [dk, ik, sf, fi]) assert.ok(row, `missing Nordic row`);
  // No EU duplicate: shared programmes stay in 2026.json only (HD-012 Q5).
  assert.ok(!grants.some((g) => g.id === 'eurostars' && g.geography.join(',') !== 'EU'));
});

test('T-036: exactly the HD-012 + HD-015 shortlists are encoded — nothing more', () => {
  const nordicIds = grants.filter((g) => ['DK', 'NO', 'FI'].includes(g.geography[0]) && g.geography.length === 1).map((g) => g.id).sort();
  assert.deepEqual(
    nordicIds,
    [
      // HD-012 first batch
      'dk-innobooster-2026',
      // HD-015 second batch
      'fi-bf-rd-smf-2026',
      'fi-sprint-grant-2026',
      'no-innovasjonskontrakter-2026',
      'no-ipn-industri-og-tjenester-2026',
      'no-skattefunn-2026',
    ],
    'only the two approved batches may exist (regional FI tracks and DK batch 2 stay out)',
  );
});

// -------- DK: Innobooster --------

test('T-024: dk-innobooster-2026 carries structural DKK facts and Copenhagen window', () => {
  assert.equal(dk.type, 'national');
  assert.deepEqual(dk.geography, ['DK']);
  assert.equal(dk.amount.currency, 'DKK');
  assert.equal(dk.amount.min, 200000);
  assert.equal(dk.amount.max, 5000000);
  assert.equal(dk.fundingRate, 0.35);
  assert.equal(dk.durationMonths.max, 24);
  assert.equal(dk.applicationWindow.opens, '2026-08-20');
  assert.equal(dk.applicationWindow.closes, '2026-10-15');
  assert.equal(dk.applicationWindow.timeZone, 'Europe/Copenhagen');
  assert.equal(dk.recurring, true);
  assert.equal(dk.checkedOn, '2026-09-07');
  // Pool page + both binding guideline PDFs are cited as sources.
  assert.ok(dk.sources.some((s) => s.includes('innobooster-4-pulje-2026')));
  assert.ok(dk.sources.some((s) => s.includes('De%20minimis')));
  assert.ok(dk.sources.some((s) => s.includes('gruppefritagelsesforordningen')));
});

test('T-024: Innobooster EU-SMV rules are strict and fail-closed on currency', () => {
  const base = { id: 'dk-co', name: 'Danske Testværk ApS', country: 'DK' };
  // 250+ employees fails the hard headcount rule (binding PDF: under 250 ansatte).
  assert.equal(matchGrant(dk, { ...base, employees: 250 }, 'sv', NOW).status, 'ineligible');
  assert.equal(matchGrant(dk, { ...base, employees: 249 }, 'sv', NOW).status, 'eligible');
  // EUR-tagged financial rule: pass with a EUR block, unknown without one (soft doubt).
  const withEur = matchGrant(dk, {
    ...base, employees: 12,
    localFinancials: { currency: 'EUR', revenue: 40_000_000, balanceTotal: 20_000_000 },
  }, 'sv', NOW);
  assert.equal(withEur.status, 'eligible');
  assert.equal(withEur.unknownSoftRules, 0);
  const noFinancials = matchGrant(dk, { ...base, employees: 12 }, 'sv', NOW);
  assert.equal(noFinancials.status, 'eligible');
  assert.equal(noFinancials.unknownSoftRules, 1);
  // A DKK block must NOT satisfy the EUR-tagged SME rule (no FX, fail closed).
  const withDkk = matchGrant(dk, {
    ...base, employees: 12,
    localFinancials: { currency: 'DKK', revenue: 8_000_000 },
  }, 'sv', NOW);
  assert.equal(withDkk.status, 'eligible');
  assert.equal(withDkk.unknownSoftRules, 1);
  // Soft financial fail downgrades to conditional, never ineligible.
  const tooBig = matchGrant(dk, {
    ...base, employees: 12,
    localFinancials: { currency: 'EUR', revenue: 60_000_000, balanceTotal: 20_000_000 },
  }, 'sv', NOW);
  assert.equal(tooBig.status, 'conditional');
});

test('T-024: Innobooster closes at 23:59:59 Europe/Copenhagen, not process TZ', () => {
  // 2026-10-15 23:59:59 CEST == 21:59:59Z; DST ends 25 Oct 2026 in Copenhagen.
  const lastSecond = matchGrant(dk, { id: 'dk-co2', name: 'Edge ApS', country: 'DK', employees: 5 }, 'sv', new Date('2026-10-15T21:59:59Z'));
  assert.equal(lastSecond.urgency.windowOpen, true);
  const afterClose = matchGrant(dk, { id: 'dk-co3', name: 'Edge ApS', country: 'DK', employees: 5 }, 'sv', new Date('2026-10-15T22:00:01Z'));
  assert.equal(afterClose.urgency.windowOpen, false);
  assert.match(afterClose.urgency.note.sv, /nästa omgång/);
});

// -------- NO: Innovasjonskontrakter + SkatteFUNN --------

test('T-024: no-innovasjonskontrakter-2026 is rolling with a structural NOK minimum', () => {
  assert.equal(ik.type, 'national');
  assert.deepEqual(ik.geography, ['NO']);
  assert.equal(ik.amount.currency, 'NOK');
  assert.equal(ik.amount.min, 1000000);
  assert.equal(ik.amount.max, undefined); // no upper limit stated on the scheme page
  assert.equal(ik.applicationWindow, undefined); // Søknadsfrist: Løpende
  const urgency = computeUrgency(ik, 'sv', NOW);
  assert.equal(urgency.windowOpen, true);
  assert.equal(urgency.daysToClose, undefined);
  assert.match(urgency.note.sv, /Löpande/);
  // Pilot-customer collaboration surfaces as soft doubt without partner facts.
  const withPartner = matchGrant(ik, { id: 'no-co', name: 'Norsk Leverandør AS', country: 'NO', partnersCountries: ['NO'] }, 'sv', NOW);
  assert.equal(withPartner.status, 'eligible');
  assert.equal(withPartner.unknownSoftRules, 0);
  const withoutPartner = matchGrant(ik, { id: 'no-co2', name: 'Norsk Leverandør AS', country: 'NO' }, 'sv', NOW);
  assert.equal(withoutPartner.status, 'eligible');
  assert.equal(withoutPartner.unknownSoftRules, 1);
});

test('T-024: no-skattefunn-2026 is a tax row with 19 % and Oslo-zone rolling window', () => {
  assert.equal(sf.type, 'tax');
  assert.deepEqual(sf.geography, ['NO']);
  assert.equal(sf.fundingRate, 0.19);
  assert.deepEqual(sf.durationMonths, { min: 1, max: 48 });
  assert.equal(sf.amount.currency, 'NOK');
  assert.equal(sf.amount.min, undefined); // cost cap lives in the note, not a grant range
  assert.equal(sf.applicationWindow.opens, '2026-01-01');
  assert.equal(sf.applicationWindow.closes, undefined); // rolling; 1 Sep is a guarantee deadline, not a close
  assert.equal(sf.applicationWindow.timeZone, 'Europe/Oslo');
  assert.equal(sf.recurring, true);
  const open = computeUrgency(sf, 'en', NOW);
  assert.equal(open.windowOpen, true);
  assert.equal(open.daysToClose, undefined);
  assert.match(open.note.en, /ongoing/);
  const beforeYear = computeUrgency(sf, 'en', new Date('2025-12-01T12:00:00Z'));
  assert.equal(beforeYear.windowOpen, false);
  assert.match(beforeYear.note.en, /Opens later/);
  // R&D qualification is surfaced as a soft question, not faked as a machine rule.
  const withProject = matchGrant(sf, { id: 'no-co3', name: 'FoU AS', country: 'NO', projectSummary: { sv: 'x', en: 'x' } }, 'sv', NOW);
  assert.equal(withProject.status, 'eligible');
  assert.equal(withProject.unknownSoftRules, 0);
  const withoutProject = matchGrant(sf, { id: 'no-co4', name: 'FoU AS', country: 'NO' }, 'sv', NOW);
  assert.equal(withoutProject.unknownSoftRules, 1);
});

// -------- FI: Sprint --------

test('T-024: fi-sprint-grant-2026 carries structural EUR facts and Helsinki window', () => {
  assert.equal(fi.type, 'national');
  assert.deepEqual(fi.geography, ['FI']);
  assert.equal(fi.amount.currency, 'EUR');
  assert.equal(fi.amount.min, 75000);
  assert.equal(fi.amount.max, 100000);
  assert.equal(fi.fundingRate, 0.75);
  assert.equal(fi.applicationWindow.opens, '2026-09-01');
  assert.equal(fi.applicationWindow.closes, undefined); // continuous call
  assert.equal(fi.applicationWindow.timeZone, 'Europe/Helsinki');
  assert.equal(fi.recurring, undefined);
  assert.equal(fi.checkedOn, '2026-09-07');
  const open = computeUrgency(fi, 'sv', NOW);
  assert.equal(open.windowOpen, true);
  assert.equal(open.daysToClose, undefined);
  const before = computeUrgency(fi, 'sv', new Date('2026-08-31T12:00:00Z'));
  assert.equal(before.windowOpen, false);
  assert.match(before.note.sv, /Öppnar senare/);
});

test('T-024: Sprint small-company rules are hard on headcount, soft on EUR financials', () => {
  const base = { id: 'fi-co', name: 'Sprint Oy', country: 'FI' };
  assert.equal(matchGrant(fi, { ...base, employees: 50 }, 'sv', NOW).status, 'ineligible');
  const small = matchGrant(fi, {
    ...base, employees: 10,
    localFinancials: { currency: 'EUR', revenue: 8_000_000, balanceTotal: 9_000_000 },
  }, 'sv', NOW);
  assert.equal(small.status, 'eligible');
  assert.equal(small.unknownSoftRules, 0);
  const noFinancials = matchGrant(fi, { ...base, employees: 10 }, 'sv', NOW);
  assert.equal(noFinancials.status, 'eligible');
  assert.equal(noFinancials.unknownSoftRules, 1);
});

// -------- Geography isolation and full-catalog integration --------

test('T-024: Nordic rows stay invisible to the wrong countries', () => {
  const se = matchGrants({ id: 'se-co', name: 'Svensk AB', country: 'SE', employees: 10 }, grants, 'sv', NOW);
  for (const id of [
    'dk-innobooster-2026',
    'no-innovasjonskontrakter-2026',
    'no-skattefunn-2026',
    'fi-sprint-grant-2026',
    'no-ipn-industri-og-tjenester-2026',
    'fi-bf-rd-smf-2026',
  ]) {
    const m = se.matches.find((x) => x.grantId === id);
    assert.equal(m.status, 'ineligible', `${id} must be ineligible for a SE company via geography`);
    assert.ok(m.ruleOutcomes.some((o) => o.ruleId === 'geography' && o.status === 'fail'));
  }
});

test('T-024: a Danish company sees the Innobooster row in the full match result', () => {
  const dkCompany = {
    id: 'dk-match', name: 'Danske Udviklere ApS', country: 'DK', employees: 12,
    projectTags: ['innovation', 'produktutveckling'],
    localFinancials: { currency: 'EUR', revenue: 5_000_000, balanceTotal: 3_000_000 },
  };
  const result = matchGrants(dkCompany, grants, 'sv', NOW);
  assert.equal(result.matches.length, grants.length);
  const m = result.matches.find((x) => x.grantId === 'dk-innobooster-2026');
  assert.equal(m.status, 'eligible');
  assert.equal(m.urgency.windowOpen, true);
  assert.equal(m.urgency.daysToClose, 39); // 2026-09-07 → close 2026-10-15 23:59:59 Europe/Copenhagen
  assert.ok(result.followUpQuestions.length >= 1, 'Nordic soft rules surface follow-up questions');
});

// -------- T-036: HD-015 second batch --------

test('T-036: no-ipn-industri-og-tjenester-2026 carries structural NOK facts and rolling Oslo window', () => {
  assert.equal(ipn.provider, 'Forskningsrådet');
  assert.equal(ipn.type, 'national');
  assert.deepEqual(ipn.geography, ['NO']);
  assert.equal(ipn.amount.currency, 'NOK');
  assert.equal(ipn.amount.min, 1_000_000);
  assert.equal(ipn.amount.max, 16_000_000);
  assert.equal(ipn.durationMonths.min, 12);
  assert.equal(ipn.durationMonths.max, 48);
  assert.equal(ipn.applicationWindow.opens, '2026-04-15');
  assert.equal(ipn.applicationWindow.timeZone, 'Europe/Oslo');
  assert.equal(ipn.applicationWindow.closes, undefined, 'rolling call: no closing date may be invented');
  assert.equal(ipn.checkedOn, '2026-09-08');
  assert.ok(ipn.sources.some((s) => s.includes('innovasjonsprosjekt-naringslivet-industri-og-tjenestenaringer')));
});

test('T-036: IPN invents no fundingRate and keeps the OR-partner requirement soft', () => {
  assert.equal(ipn.fundingRate, undefined, 'the support share is a state-aid matrix, not one number');
  assert.equal(ipn.eligibility.length, 1);
  const rule = ipn.eligibility[0];
  assert.equal(rule.op, 'exists');
  assert.equal(rule.severity, 'soft', 'partner OR R&D-provider cannot be hard-coded without losing a valid route');
  for (const lang of ['sv', 'en']) assert.ok(rule.label[lang].length > 0);
  // Foretaksregisteret / incentive effect are unmodelled facts and must live in watchFor.
  assert.ok(ipn.watchFor.sv.includes('Foretaksregisteret'));
  assert.ok(ipn.watchFor.en.toLowerCase().includes('incentive effect'));
});

test('T-036: fi-bf-rd-smf-2026 encodes no amount, no rate and no window (continuous call)', () => {
  assert.equal(bf.provider, 'Business Finland');
  assert.equal(bf.type, 'national');
  assert.deepEqual(bf.geography, ['FI']);
  assert.equal(bf.amount, undefined, 'no amount frame is published on the service page');
  assert.equal(bf.fundingRate, undefined, 'the share is a 40/50/60 % matrix, not one number');
  assert.equal(bf.applicationWindow, undefined, 'continuous call → the engine reports rolling applications');
  assert.equal(bf.checkedOn, '2026-09-08');
  assert.ok(bf.sources.some((s) => s.includes('research-and-development-funding')));
  // Grant vs loan must be explicit in both languages.
  assert.ok(bf.watchFor.sv.includes('lån'));
  assert.ok(bf.watchFor.en.includes('loan'));
});

test('T-036: BF midcap rule is a soft EUR ceiling with no employee hard gate', () => {
  assert.equal(bf.eligibility.length, 1);
  const rule = bf.eligibility[0];
  assert.equal(rule.field, 'derived.revenueOrBalance');
  assert.equal(rule.op, 'lte');
  assert.equal(rule.value, 300_000_000);
  assert.equal(rule.currency, 'EUR');
  assert.equal(rule.severity, 'soft');
  assert.ok(!bf.eligibility.some((r) => r.field === 'employees'), 'midcaps may exceed 250 employees');
});

test('T-036: BF EUR rule fails closed against a SEK-only Finnish profile (no FX)', () => {
  const sekProfile = {
    id: 'fi-sek', name: 'Suomi Oy', country: 'FI', employees: 80,
    revenue: 20_000_000, // SEK by legacy default
  };
  const m = matchGrant(bf, sekProfile, 'sv', NOW);
  const outcome = m.ruleOutcomes.find((o) => o.ruleId === 'bf-rd-size');
  assert.equal(outcome.status, 'unknown', 'a SEK figure must never be compared to an EUR ceiling');
});

test('T-036: a Finnish midcap sees the BF row as rolling and eligible', () => {
  const fiCompany = {
    id: 'fi-midcap', name: 'Kasvu Oy', country: 'FI', employees: 400,
    projectTags: ['fou', 'innovation'],
    localFinancials: { currency: 'EUR', revenue: 250_000_000 },
  };
  const m = matchGrant(bf, fiCompany, 'sv', NOW);
  assert.equal(m.status, 'eligible');
  const urgency = computeUrgency(bf, 'sv', NOW);
  assert.equal(urgency.daysToClose, undefined, 'continuous call has no countdown');
});

test('T-036: a Norwegian company sees the IPN row alongside the batch-1 NO rows', () => {
  const noCompany = {
    id: 'no-match', name: 'Norsk Industri AS', country: 'NO', employees: 60,
    projectTags: ['fou', 'industri'],
    partnersCountries: ['NO'],
  };
  const result = matchGrants(noCompany, grants, 'sv', NOW);
  assert.equal(result.matches.length, grants.length);
  const m = result.matches.find((x) => x.grantId === 'no-ipn-industri-og-tjenester-2026');
  assert.equal(m.status, 'eligible');
  assert.equal(m.urgency.windowOpen, true);
});

test('T-036/HD-015 Q4: the Eurostars row carries the IFD Danish cap note, not a new row', () => {
  const es = getGrant(grants, 'eurostars');
  assert.ok(es.watchFor.sv.includes('300 000 EUR'));
  assert.ok(es.watchFor.sv.includes('500 000 EUR'));
  assert.ok(es.watchFor.en.includes('EUR 300,000'));
  assert.ok(es.watchFor.en.includes('EUR 500,000'));
  assert.ok(es.sources.some((s) => s.includes('innovationsfonden.dk')));
  assert.equal(es.checkedOn, '2026-09-08');
  assert.deepEqual(es.geography, ['EU'], 'no DK row and no geography change');
  assert.ok(!grants.some((g) => g.id.startsWith('dk-') && g.id !== 'dk-innobooster-2026'), 'DK stays fail-closed');
});

test('T-036: no regional FI row was encoded (HD-015 Q2 deferral)', () => {
  assert.ok(!grants.some((g) => g.id.includes('kehittamisavustus')), 'regional FI awaits region tokens');
  assert.ok(!grants.some((g) => g.geography.includes('FI') && g.type === 'regional'));
});
