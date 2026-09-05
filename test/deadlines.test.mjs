/** Deadline / urgency tests (T-002: R-10 regression protection).
 *
 *  applicationWindow dates are calendar dates in Europe/Stockholm (docs/DATA-MODEL.md),
 *  resolved independently of the process timezone — CI/matrix and the AC TZ loop
 *  (UTC, Europe/Stockholm, Pacific/Auckland, Etc/GMT-14, Etc/GMT+12) verify that
 *  these assertions are identical under any TZ.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrants, getGrant } from '../lib/catalog.js';
import { computeUrgency } from '../lib/engine/deadlines.js';

const NOW = new Date('2026-09-04T12:00:00Z'); // 14:00 in Stockholm (CEST)
const grants = loadGrants();

test('R-10: daysToClose is identical under any process TZ (was 7 in Auckland)', () => {
  const oks = getGrant(grants, 'interreg-oks'); // closes 2026-09-11 (Stockholm)
  const urg = computeUrgency(oks, 'sv', NOW);
  assert.equal(urg.windowOpen, true);
  assert.equal(urg.daysToClose, 8); // ceil((2026-09-11T23:59:59+02:00 - NOW) / day)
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

// Ported from smoke.test.mjs (the former lines ~71-74), but NOT asserted as the old
// fact: the catalog says opens 2026-09-01 while Vinnova moved the opening to
// 2026-10-12 (finding D-8; T-007 fixes the data). A correct-world assertion is
// windowOpen === false at NOW; asserting that now would fail against the current
// catalog, and asserting true would lock in a wrong fact. Wait for T-007.
test(
  'D-8: vinnova-innovativa-startups-2026 open state at 2026-09-04',
  { todo: 'D-8: catalog opens date is wrong (opens 2026-10-12 per vinnova.se); enable after T-007 with windowOpen === false + opens-in-N-days' },
  () => {
    const startups = getGrant(grants, 'vinnova-innovativa-startups-2026');
    const urg = computeUrgency(startups, 'sv', NOW);
    assert.equal(urg.windowOpen, false);
  },
);
