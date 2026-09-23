/** T-030 / A2-R1: ICS must use the catalog close date, not a rounded countdown. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrants } from '../lib/catalog.js';
import { listDeadlines } from '../lib/engine/reminders.js';
import { toIcs } from '../lib/engine/ics.js';

const NOW = new Date('2026-09-04T12:00:00Z');
const grants = loadGrants();

function eventFor(ics, grantId) {
  return ics
    .split('BEGIN:VEVENT')
    .find((block) => block.includes(`UID:${grantId}@salesos-grants`));
}

test('T-030: reminders preserve the exact catalog close date', () => {
  const reminders = listDeadlines(grants, 'sv', { maxDays: 14, now: NOW });
  const byId = Object.fromEntries(reminders.map((reminder) => [reminder.grantId, reminder]));

  assert.equal(byId['vinnova-test-demo-smf-2026'].closesOn, '2026-09-08');
  assert.equal(byId.eurostars.closesOn, '2026-09-10');
  assert.equal(byId['interreg-oks'].closesOn, '2026-09-11');
});

test('T-030: ICS events occur on each source close date, never the rounded next day', () => {
  const reminders = listDeadlines(grants, 'sv', { maxDays: 14, now: NOW });
  const ics = toIcs(reminders, 'sv', NOW);

  const testDemo = eventFor(ics, 'vinnova-test-demo-smf-2026');
  assert.match(testDemo, /DTSTART;VALUE=DATE:20260908\r?\n/);
  assert.match(testDemo, /DTEND;VALUE=DATE:20260909\r?\n/);

  const eurostars = eventFor(ics, 'eurostars');
  assert.match(eurostars, /DTSTART;VALUE=DATE:20260910\r?\n/);

  const interreg = eventFor(ics, 'interreg-oks');
  assert.match(interreg, /DTSTART;VALUE=DATE:20260911\r?\n/);
  assert.doesNotMatch(interreg, /DTSTART;VALUE=DATE:20260912/);
});

test('T-030: hand-built legacy reminders without closesOn retain countdown fallback', () => {
  const legacy = {
    grantId: 'legacy-reminder',
    grantName: { sv: 'Äldre påminnelse', en: 'Legacy reminder' },
    provider: 'Example',
    phase: 1,
    url: 'https://example.test',
    windowOpen: true,
    daysToClose: 5,
    note: { sv: 'Test', en: 'Test' },
  };

  const ics = toIcs([legacy], 'en', NOW);
  assert.match(ics, /DTSTART;VALUE=DATE:20260909\r?\n/);
});
