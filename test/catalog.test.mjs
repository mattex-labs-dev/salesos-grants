/** Catalog tests (T-002: split of test/smoke.test.mjs into node:test files). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrants, getGrant } from '../lib/catalog.js';

const grants = loadGrants();

// exact-count assertion intentionally avoided: T-007 will split an entry (T-008 rule: use >= 13)
test('catalog loads with at least 13 grants', () => {
  assert.ok(grants.length >= 13, `expected >= 13 grants, got ${grants.length}`);
});

test('grant ids are unique', () => {
  const ids = grants.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, 'grant ids must be unique');
});

test('known grant retrievable by id', () => {
  assert.ok(getGrant(grants, 'vinnova-innovativa-startups-2026'), 'expected startup grant in catalog');
});
