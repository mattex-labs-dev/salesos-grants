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

test('ICS output neutralizes CR/CRLF line breaks and control characters against property injection', () => {
  const hostile = {
    grantId: 'hostile\r\nX-EVIL:1',
    grantName: { sv: 'Titel\r\nBEGIN:VALARM\rTRIGGER:-PT1M', en: 'Title\r\nBEGIN:VALARM\rTRIGGER:-PT1M' },
    provider: 'Provider;Co,Inc\\Test',
    phase: 1,
    url: 'https://example.test/call\r\nSUMMARY:Injected',
    closesOn: '2026-09-15',
    windowOpen: true,
    daysToClose: 11,
    note: { sv: 'Rad 1\r\nRad 2\rRad 3\nRad 4', en: 'Line 1\r\nLine 2\rLine 3\nLine 4' },
  };

  const ics = toIcs([hostile], 'en', NOW);
  const rawLines = ics.trimEnd().split('\r\n');
  for (const line of rawLines) {
    assert.equal(/[\r\n]/.test(line), false, `unexpected bare CR/LF inside line: ${JSON.stringify(line)}`);
  }
  assert.equal(rawLines.some((l) => l.startsWith('X-EVIL:')), false);
  assert.equal(rawLines.some((l) => l.startsWith('BEGIN:VALARM')), false);
  assert.equal(rawLines.some((l) => l.startsWith('TRIGGER:')), false);
  assert.equal(rawLines.filter((l) => l.startsWith('SUMMARY:')).length, 1);
  assert.match(ics, /SUMMARY:Title\\nBEGIN:VALARM\\nTRIGGER:-PT1M\r\n/);
  assert.match(ics, /UID:hostileX-EVIL:1@salesos-grants\r\n/);
  assert.match(ics, /URL:https:\/\/example\.test\/callSUMMARY:Injected\r\n/);
});

test('ICS lines are folded to at most 75 octets without splitting escapes or UTF-8', () => {
  const long = {
    grantId: 'long-line',
    grantName: {
      sv: 'Grön omställning för små företag — ett mycket långt utlys namn med åäö och, semikolon; överallt',
      en: 'Green transition for small companies — a very long call name with punctuation, and; more',
    },
    provider: 'Energimyndigheten',
    phase: 2,
    url: 'https://example.test/calls/2026/green-transition-for-small-and-medium-sized-enterprises',
    closesOn: '2026-10-01',
    windowOpen: true,
    daysToClose: 27,
    note: { sv: 'Stänger snart\u0007, ansök via portalen innan sista dagen för att hinna komplettera', en: 'Closing soon, apply via the portal' },
  };

  const ics = toIcs([long], 'sv', NOW);
  const rawLines = ics.trimEnd().split('\r\n');
  for (const line of rawLines) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `line exceeds 75 octets (${Buffer.byteLength(line, 'utf8')}): ${line}`);
  }
  // Continuation lines carry exactly one leading space and unfolding restores
  // the escaped property values byte-for-byte.
  const unfolded = ics.replace(/\r\n /g, '');
  assert.match(unfolded, /SUMMARY:Grön omställning för små företag — ett mycket långt utlys namn med åäö och\\, semikolon\\; överallt\r\n/);
  assert.match(unfolded, new RegExp(`DESCRIPTION:Energimyndigheten — Stänger snart\\\\, ansök via portalen innan sista dagen för att hinna komplettera ${long.url.replace(/\//g, '\\/')}\\r\\n`));
  assert.equal(ics.includes('\u0007'), false, 'C0 controls other than CR/LF are stripped from text values');
});

