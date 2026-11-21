/** T-033: complete validation for optional catalog blocks and boundary fields. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrants, validateGrant } from '../lib/catalog.js';

const template = loadGrants().find((grant) => grant.id === 'vinnova-innovativa-startups-2026');

function candidate() {
  return structuredClone(template);
}

function invalidCase(name, mutate, expected) {
  test(`T-033: rejects ${name}`, () => {
    const grant = candidate();
    mutate(grant);
    assert.throws(() => validateGrant(grant, 't033.json'), expected);
  });
}

for (const [description, id] of [
  ['a grant id with a path separator', 'acme/call-2026'],
  ['a grant id with whitespace', 'acme call 2026'],
  ['a grant id with a dot', 'acme.call.2026'],
  ['a grant id with control characters', 'acme\r\ncall'],
  ['a grant id over 128 characters', 'a'.repeat(129)],
]) {
  invalidCase(description, (grant) => { grant.id = id; }, /id: must match \/\^\[A-Za-z0-9_-\]\{1,128\}/);
}

test('T-033: a boundary-length slug grant id is accepted', () => {
  const grant = candidate();
  grant.id = 'a'.repeat(128);
  assert.doesNotThrow(() => validateGrant(grant, 'valid-id.json'));
});

invalidCase('a non-object amount block', (grant) => { grant.amount = null; }, /amount: must be an object/);
invalidCase('an amount without currency', (grant) => { grant.amount = { max: 1 }; }, /amount\.currency: must be one of SEK\|EUR\|DKK\|NOK/);
invalidCase('a non-finite amount bound', (grant) => { grant.amount.min = Number.POSITIVE_INFINITY; }, /amount\.min: must be a finite non-negative number/);
invalidCase('a negative amount bound', (grant) => { grant.amount.min = -1; }, /amount\.min: must be a finite non-negative number/);
invalidCase('an inverted amount range', (grant) => { grant.amount = { currency: 'SEK', min: 2, max: 1 }; }, /amount: min must be <= max/);
invalidCase('an incomplete amount note', (grant) => { grant.amount.note = { sv: 'Bara svenska' }; }, /amount\.note: must have non-empty sv and en/);

invalidCase('a non-object duration block', (grant) => { grant.durationMonths = []; }, /durationMonths: must be an object/);
invalidCase('an empty duration block', (grant) => { grant.durationMonths = {}; }, /durationMonths: must define min or max/);
invalidCase('a non-positive duration', (grant) => { grant.durationMonths.min = 0; }, /durationMonths\.min: must be a finite number > 0/);
invalidCase('an inverted duration range', (grant) => { grant.durationMonths = { min: 12, max: 3 }; }, /durationMonths: min must be <= max/);

invalidCase('a non-object application window', (grant) => { grant.applicationWindow = 'rolling'; }, /applicationWindow: must be an object/);
invalidCase('an impossible opening date', (grant) => { grant.applicationWindow.opens = '2026-02-30'; }, /applicationWindow\.opens: must be a real ISO calendar date/);
invalidCase('an impossible checkedOn date', (grant) => { grant.checkedOn = '2026-02-30'; }, /checkedOn: must be a real ISO calendar date/);
invalidCase('an inverted application window', (grant) => {
  grant.applicationWindow = { opens: '2027-01-13', closes: '2027-01-12' };
}, /applicationWindow: opens must be <= closes/);
invalidCase('an incomplete application-window note', (grant) => {
  grant.applicationWindow.note = { en: 'English only' };
}, /applicationWindow\.note: must have non-empty sv and en/);

invalidCase('a non-finite funding rate', (grant) => { grant.fundingRate = Number.NaN; }, /fundingRate: must be a finite number from 0 to 1/);
invalidCase('a non-boolean recurring flag', (grant) => { grant.recurring = 'yes'; }, /recurring: must be boolean when present/);

for (const [description, value] of [
  ['a relative grant URL', '/relative'],
  ['a non-HTTP grant URL', 'ftp://example.test/call'],
  ['a credential-bearing grant URL', 'https://user:secret@example.test/call'],
]) {
  invalidCase(description, (grant) => { grant.url = value; }, /url: must be an absolute HTTP\(S\) URL without credentials/);
}
invalidCase('a malformed source URL', (grant) => { grant.sources = ['not a URL']; }, /sources: must contain at least one absolute HTTP\(S\) URL/);

for (const token of ['NORDIC', 'SWE', 'se']) {
  invalidCase(`unknown geography token ${token}`, (grant) => { grant.geography = [token]; }, /geography: must be a non-empty array of ISO alpha-2 codes or defined set names/);
}

invalidCase('an unknown named set in a set rule', (grant) => {
  grant.eligibility = [{
    id: 'unknown-set',
    field: 'partnersCountries',
    op: 'includesAny',
    values: ['NORDIC'],
    severity: 'hard',
    label: { sv: 'Partner', en: 'Partner' },
  }];
}, /includesAny requires values: ISO alpha-2 codes or defined set names/);
invalidCase('a mistyped numeric operand even when another bound exists', (grant) => {
  grant.eligibility = [{
    id: 'bad-numeric-fallback',
    field: 'employees',
    op: 'gte',
    value: 'ten',
    min: 10,
    severity: 'hard',
    label: { sv: 'Anställda', en: 'Employees' },
  }];
}, /gte value must be a finite number when present/);
invalidCase('an inverted between rule range', (grant) => {
  grant.eligibility = [{
    id: 'bad-between',
    field: 'employees',
    op: 'between',
    min: 10,
    max: 1,
    severity: 'hard',
    label: { sv: 'Anställda', en: 'Employees' },
  }];
}, /between requires min <= max/);
invalidCase('a non-numeric currency-tagged eq rule', (grant) => {
  grant.eligibility = [{
    id: 'bad-money-eq',
    field: 'revenue',
    op: 'eq',
    value: true,
    currency: 'DKK',
    severity: 'hard',
    label: { sv: 'Omsättning', en: 'Revenue' },
  }];
}, /currency-tagged eq requires a numeric value/);
invalidCase('a fractional countIn minimum', (grant) => {
  grant.eligibility = [{
    id: 'bad-count',
    field: 'partnersCountries',
    op: 'countIn',
    min: 1.5,
    values: ['EU'],
    severity: 'hard',
    label: { sv: 'Partner', en: 'Partner' },
  }];
}, /countIn requires integer min >= 1/);
invalidCase('excludeApplicantCountry outside countIn', (grant) => {
  grant.eligibility = [{
    id: 'bad-exclusion',
    field: 'partnersCountries',
    op: 'includesAny',
    values: ['DK'],
    excludeApplicantCountry: true,
    severity: 'hard',
    label: { sv: 'Partner', en: 'Partner' },
  }];
}, /excludeApplicantCountry is only valid for countIn/);

test('T-033: valid boundary values and every defined geo set remain accepted', () => {
  const grant = candidate();
  grant.amount = {
    min: 0,
    max: 0,
    currency: 'NOK',
    note: { sv: 'Noll är explicit.', en: 'Zero is explicit.' },
  };
  grant.durationMonths = { min: 0.5, max: 0.5 };
  grant.applicationWindow = {
    opens: '2028-02-29',
    closes: '2028-02-29',
    timeZone: 'Europe/Oslo',
    note: { sv: 'Skottdag.', en: 'Leap day.' },
  };
  grant.fundingRate = 0;
  grant.recurring = false;
  grant.url = 'http://example.test/call';
  grant.sources = ['https://example.test/source'];
  grant.geography = ['SE', 'EU', 'EEA', 'EUROSTARS', 'HE_ASSOCIATED', 'INTERREG_OKS', 'ANY'];
  grant.eligibility = [{
    id: 'sets',
    field: 'partnersCountries',
    op: 'countIn',
    min: 1,
    values: ['DK', 'EU', 'EEA', 'EUROSTARS', 'HE_ASSOCIATED', 'INTERREG_OKS', 'ANY'],
    excludeApplicantCountry: false,
    severity: 'hard',
    label: { sv: 'Partner', en: 'Partner' },
  }];
  assert.doesNotThrow(() => validateGrant(grant, 'valid-boundaries.json'));
});
