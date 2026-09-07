/** Deadline / urgency tests (T-002/T-029: R-10 regression protection).
 *
 *  applicationWindow dates use their optional IANA timeZone and default to
 *  Europe/Stockholm. Resolution is independent of process timezone — CI/matrix
 *  and the AC TZ loop verify that these assertions are identical under any TZ.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrants, getGrant, validateGrant } from '../lib/catalog.js';
import { computeUrgency } from '../lib/engine/deadlines.js';

const NOW = new Date('2026-09-04T12:00:00Z'); // 14:00 in Stockholm (CEST)
const grants = loadGrants();

test('R-10: daysToClose is identical under any process TZ (was 7 in Auckland)', () => {
  const oks = getGrant(grants, 'interreg-oks'); // closes 2026-09-11 (Stockholm)
  const urg = computeUrgency(oks, 'sv', NOW);
  assert.equal(urg.windowOpen, true);
  assert.equal(urg.daysToClose, 8); // ceil((2026-09-11T23:59:59+02:00 - NOW) / day)
});

test('T-029: omitted timeZone is byte-compatible with explicit Europe/Stockholm', () => {
  const implicit = { applicationWindow: { opens: '2026-01-10', closes: '2026-01-15' } };
  const explicit = {
    applicationWindow: {
      opens: '2026-01-10',
      closes: '2026-01-15',
      timeZone: 'Europe/Stockholm',
    },
  };
  assert.deepEqual(computeUrgency(implicit, 'en', NOW), computeUrgency(explicit, 'en', NOW));
  // The established cutoff was exactly 23:59:59.000 local, not the final millisecond.
  const halfSecondAfterLegacyCutoff = new Date('2026-01-15T22:59:59.500Z');
  assert.equal(computeUrgency(implicit, 'en', halfSecondAfterLegacyCutoff).windowOpen, false);
});

test('T-029: a per-window IANA zone controls the local end-of-day boundary', () => {
  const at = new Date('2026-01-15T22:30:00Z');
  const stockholm = {
    applicationWindow: { closes: '2026-01-15', timeZone: 'Europe/Stockholm' },
  };
  const helsinki = {
    applicationWindow: { closes: '2026-01-15', timeZone: 'Europe/Helsinki' },
  };

  assert.equal(computeUrgency(stockholm, 'en', at).windowOpen, true);
  assert.equal(computeUrgency(helsinki, 'en', at).windowOpen, false);
});

test('T-029: catalog validation accepts IANA zones and rejects unknown identifiers', () => {
  const template = getGrant(grants, 'interreg-oks');
  assert.doesNotThrow(() => validateGrant({
    ...template,
    id: 'timezone-valid',
    applicationWindow: { closes: '2026-09-11', timeZone: 'Europe/Copenhagen' },
  }, 'timezone.json'));
  assert.throws(() => validateGrant({
    ...template,
    id: 'timezone-invalid',
    applicationWindow: { closes: '2026-09-11', timeZone: 'Nordic/Copenhagen' },
  }, 'timezone.json'), /applicationWindow\.timeZone: must be a valid IANA time-zone identifier/);
});

test('grant without window reports rolling applications', () => {
  const edih = getGrant(grants, 'edih-sverige');
  const urg = computeUrgency(edih, 'sv', NOW);
  assert.equal(urg.windowOpen, true);
  assert.match(urg.note.sv, /Löpande ansökningar/);
});

test('closed window -> windowOpen false with closed message', () => {
  const fake = { applicationWindow: { closes: '2026-08-01' }, recurring: false };
  const urg = computeUrgency(fake, 'sv', NOW);
  assert.equal(urg.windowOpen, false);
  assert.match(urg.note.sv, /Ansökningsfönstret är stängt/);
});

test('closed recurring window suggests the next round', () => {
  const fake = { applicationWindow: { closes: '2026-08-01' }, recurring: true };
  const urg = computeUrgency(fake, 'en', NOW);
  assert.equal(urg.windowOpen, false);
  assert.match(urg.note.en, /next round/);
});

test('future opening -> windowOpen false, names the date', () => {
  const fake = { applicationWindow: { opens: '2027-01-15' } };
  const urg = computeUrgency(fake, 'sv', NOW);
  assert.equal(urg.windowOpen, false);
  assert.match(urg.note.sv, /2027-01-15/);
});

// Originally a TODO in T-002 (the catalog claimed opens 2026-09-01 while Vinnova had
// postponed to 2026-10-12, finding D-8). T-007 corrected the data — assert the
// correct world: at 2026-09-04 the window is NOT open and opens in 38 days.
test('D-8: vinnova-innovativa-startups-2026 not yet open at 2026-09-04 (opens 2026-10-12)', () => {
  const startups = getGrant(grants, 'vinnova-innovativa-startups-2026');
  const urg = computeUrgency(startups, 'sv', NOW);
  assert.equal(urg.windowOpen, false);
  assert.match(urg.note.sv, /2026-10-12/);
  assert.match(urg.note.sv, /om 38 dagar/);
  assert.match(urg.note.en, /in 38 days/);
});
