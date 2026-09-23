/** P4 copy fix (T-047): count+noun phrases must agree in number.
 *
 * Before this fix the engine emitted "om 1 dagar" / "in 1 days", "1 stängda
 * engångsutlysningar" and "1 frågor" — grammatically wrong, customer-visible
 * Swedish (and English) in the briefing, deadline notes, next-actions and the
 * catalog-freshness summary. `countNoun` centralises singular/plural
 * agreement; these tests guard it at the unit level and through the real
 * deadline/briefing/freshness paths.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countNoun } from '../lib/i18n.js';
import { computeUrgency } from '../lib/engine/deadlines.js';
import { generateBriefing } from '../lib/engine/briefing.js';
import { catalogFreshness } from '../lib/engine/freshness.js';
import { loadGrants } from '../lib/catalog.js';

test('T-047: countNoun is singular only for exactly 1, in both languages', () => {
  assert.equal(countNoun(0, 'dag', 'dagar'), '0 dagar');
  assert.equal(countNoun(1, 'dag', 'dagar'), '1 dag');
  assert.equal(countNoun(2, 'dag', 'dagar'), '2 dagar');
  assert.equal(countNoun(1, 'day', 'days'), '1 day');
  assert.equal(countNoun(7, 'day', 'days'), '7 days');
});

test('T-047: a window opening tomorrow reads "om 1 dag", never "om 1 dagar"', () => {
  const grant = { applicationWindow: { opens: '2026-09-13' } };
  const now = new Date('2026-09-12T12:00:00Z');
  const sv = computeUrgency(grant, 'sv', now);
  const en = computeUrgency(grant, 'en', now);
  assert.match(sv.note.sv, /om 1 dag/);
  assert.doesNotMatch(sv.note.sv, /1 dagar/);
  assert.match(en.note.en, /in 1 day/);
  assert.doesNotMatch(en.note.en, /1 days/);
});

test('T-047: a window closing tomorrow reads "1 dag kvar", never "1 dagar kvar"', () => {
  const grant = { applicationWindow: { closes: '2026-09-13' } };
  const now = new Date('2026-09-12T23:00:00Z');
  const sv = computeUrgency(grant, 'sv', now);
  const en = computeUrgency(grant, 'en', now);
  assert.match(sv.note.sv, /1 dag kvar/);
  assert.doesNotMatch(sv.note.sv, /1 dagar/);
  assert.match(en.note.en, /1 day left/);
  assert.doesNotMatch(en.note.en, /1 days/);
});

test('T-047: briefing one day out says "stänger om 1 dag", never "1 dagar"', () => {
  const match = { matches: [], companyName: 'Sparse Co', followUpQuestions: [] };
  const completeness = { score: 100, missing: [] };
  const reminders = [
    { daysToClose: 1, grantName: { sv: 'Testbidrag', en: 'Test grant' }, grantId: 't' },
  ];
  const sv = generateBriefing(match, completeness, reminders, 'sv');
  const en = generateBriefing(match, completeness, reminders, 'en');

  assert.match(sv.spokenText, /om 1 dag/);
  assert.doesNotMatch(sv.spokenText, /1 dagar/);
  assert.ok(sv.bullets.some((b) => /stänger om 1 dag/.test(b.sv)));
  assert.match(en.spokenText, /in 1 day/);
  assert.doesNotMatch(en.spokenText, /1 days/);
  assert.ok(en.bullets.some((b) => /closes in 1 day/.test(b.en)));
});

test('T-047: freshness summary agrees in number with the real catalog', () => {
  const NOW = new Date('2026-09-11T12:00:00Z');
  const report = catalogFreshness(loadGrants(), NOW);
  // Exactly one dead row today: must read "1 stängd engångsutlysning", never plural.
  assert.match(report.summary.sv, /1 stängd engångsutlysning/);
  assert.doesNotMatch(report.summary.sv, /1 stängda engångsutlysningar/);
  assert.match(report.summary.en, /1 closed one-off call/);
  assert.doesNotMatch(report.summary.en, /1 closed one-off calls/);

  // A 1-day threshold reads "1 dag"/"1 day", never "1 dagar"/"1 days".
  const oneDay = catalogFreshness(loadGrants(), NOW, 1);
  assert.match(oneDay.summary.sv, /1 dag/);
  assert.doesNotMatch(oneDay.summary.sv, /1 dagar/);
  assert.match(oneDay.summary.en, /1 day/);
  assert.doesNotMatch(oneDay.summary.en, /1 days/);
});
