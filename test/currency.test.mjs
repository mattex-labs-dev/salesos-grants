/** T-029: Nordic currencies are explicit and never compared across currencies. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENCIES,
  generateDraft,
  loadGrants,
  matchGrant,
  validateGrant,
} from '../lib/index.js';

const NOW = new Date('2026-09-04T12:00:00Z');
const template = loadGrants()[0];
const label = { sv: 'Minsta omsättning', en: 'Minimum revenue' };

function currencyGrant(currency, field = 'revenue') {
  return {
    ...template,
    id: `currency-${currency.toLowerCase()}-${field.replaceAll('.', '-')}`,
    geography: ['DK'],
    amount: { max: 1_000_000, currency },
    eligibility: [{
      id: 'currency-threshold',
      field,
      op: field.startsWith('budget.') ? 'lte' : 'gte',
      value: 1_000_000,
      currency,
      severity: 'hard',
      label,
    }],
  };
}

const company = {
  id: 'dk-company',
  name: 'Danish test company',
  country: 'DK',
};

test('T-029: one shared currency vocabulary includes DKK and NOK', () => {
  assert.deepEqual(CURRENCIES, ['SEK', 'EUR', 'DKK', 'NOK']);
  assert.doesNotThrow(() => validateGrant(currencyGrant('DKK'), 'dk.json'));
  assert.doesNotThrow(() => validateGrant(currencyGrant('NOK'), 'no.json'));
});

test('T-029: catalog validation rejects unsupported or misplaced rule currencies', () => {
  assert.throws(
    () => validateGrant(currencyGrant('USD'), 'bad.json'),
    /currency must be one of SEK\|EUR\|DKK\|NOK/,
  );

  const invalidField = currencyGrant('DKK');
  invalidField.eligibility[0].field = 'employees';
  assert.throws(
    () => validateGrant(invalidField, 'bad-rule.json'),
    /currency is only valid for monetary fields/,
  );
});

test('T-029: a monetary rule passes only against a matching currency block', () => {
  const grant = currencyGrant('DKK');

  const legacyOnly = matchGrant(grant, { ...company, revenue: 2_000_000 }, 'en', NOW);
  assert.equal(legacyOnly.ruleOutcomes[0].status, 'unknown');
  assert.equal(legacyOnly.status, 'needs-review');

  const matching = matchGrant(grant, {
    ...company,
    revenue: 1,
    localFinancials: { currency: 'DKK', revenue: 2_000_000 },
  }, 'en', NOW);
  assert.equal(matching.ruleOutcomes[0].status, 'pass');
  assert.equal(matching.status, 'eligible');

  const mismatched = matchGrant(grant, {
    ...company,
    localFinancials: { currency: 'NOK', revenue: 2_000_000 },
  }, 'en', NOW);
  assert.equal(mismatched.ruleOutcomes[0].status, 'unknown');
  assert.equal(mismatched.status, 'needs-review');
});

test('T-029: omitted rule currency preserves legacy SEK semantics', () => {
  const grant = currencyGrant('SEK');
  delete grant.eligibility[0].currency;
  const result = matchGrant(grant, { ...company, revenue: 2_000_000 }, 'en', NOW);
  assert.equal(result.ruleOutcomes[0].status, 'pass');
});

test('T-029: currency-safe rules cover canonical local budget fields', () => {
  const grant = currencyGrant('NOK', 'budget.requested');
  const result = matchGrant(grant, {
    ...company,
    country: 'DK',
    localFinancials: {
      currency: 'NOK',
      budget: { requested: 900_000 },
    },
  }, 'en', NOW);
  assert.equal(result.ruleOutcomes[0].status, 'pass');
});

test('T-029: draft never compares an SEK budget with an EUR grant cap', () => {
  const grant = {
    ...template,
    amount: { max: 100, currency: 'EUR' },
  };
  const legacyDraft = generateDraft({
    ...company,
    country: 'SE',
    budget: { requestedSEK: 200 },
  }, grant, 'en', NOW);
  assert.doesNotMatch(legacyDraft, /Requested amount exceeds the cap/);

  const eurDraft = generateDraft({
    ...company,
    country: 'SE',
    localFinancials: { currency: 'EUR', budget: { requested: 200 } },
  }, grant, 'en', NOW);
  assert.match(eurDraft, /Requested amount exceeds the cap \(100 EUR\)/);
});
