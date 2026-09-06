/** Draft generation tests (T-002: split of smoke.test.mjs + R-9 injectable `now`). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGrants, getGrant } from '../lib/catalog.js';
import { generateDraft } from '../lib/application/draft.js';

const NOW = new Date('2026-09-04T12:00:00Z');
const grants = loadGrants();
const exampleSme = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../data/companies/example-sme.json', import.meta.url)),
    'utf8',
  ),
);

test('sv draft: Swedish title, company name, synthetic partner', () => {
  const md = generateDraft(exampleSme, getGrant(grants, 'vinnova-innovativa-startups-2026'), 'sv');
  assert.ok(md.startsWith('# Utkast till bidragsansökan'), 'draft title in Swedish');
  assert.ok(md.includes('Example SME AB'), 'draft must contain company name');
  assert.ok(md.includes('Example Partner ApS'), 'draft must contain partners (synthetic)');
});

test('en draft: English title and company name', () => {
  const mdEn = generateDraft(exampleSme, getGrant(grants, 'eurostars'), 'en');
  assert.ok(mdEn.startsWith('# Grant application draft'), 'draft title in English');
  assert.ok(mdEn.includes('Example SME AB'), 'en draft must contain company name');
});

test('R-9: optional `now` makes the draft deterministic (byte-identical for a fixed now)', () => {
  const grant = getGrant(grants, 'eurostars');
  const a = generateDraft(exampleSme, grant, 'en', NOW);
  const b = generateDraft(exampleSme, grant, 'en', NOW);
  assert.equal(a, b);
  assert.ok(a.includes('· 2026-09-04'), 'generated-on line uses the injected date');
});

test('existing signature unchanged: 3-argument call still works', () => {
  const md = generateDraft(exampleSme, getGrant(grants, 'almi-finansiering'), 'sv');
  assert.ok(md.startsWith('# Utkast till bidragsansökan'));
});
