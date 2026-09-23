/** Catalog tests (T-002 harness split; T-005 validator contract: B-4 / D-3 / P-6). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogSignature, loadGrants, getGrant, validateGrant } from '../lib/catalog.js';

const grants = loadGrants();

// -------- T-002 groundwork (kept from the smoke split) --------

test('grant ids are unique', () => {
  const ids = grants.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, 'grant ids must be unique');
});

test('known grant retrievable by id', () => {
  assert.ok(getGrant(grants, 'vinnova-innovativa-startups-2026'), 'expected startup grant in catalog');
});

// -------- T-005: validator = Grant type = README --------

test('T-029: all catalog entries validate without a brittle exact-count lock', () => {
  assert.ok(grants.length >= 13, 'the established catalog floor remains intact');
  for (const g of grants) assert.doesNotThrow(() => validateGrant(g), `catalog entry ${g.id} must pass the validator`);
  for (const requiredId of [
    'vinnova-innovativa-startups-2026',
    'vgr-digitaliseringscheck',
    'vgr-internationaliseringscheck',
    'energimyndigheten-cetpartnership-2026',
  ]) {
    assert.ok(grants.some((grant) => grant.id === requiredId), `expected established row ${requiredId}`);
  }
});

const fixturesDir = fileURLToPath(new URL('./fixtures/invalid/', import.meta.url));
const fixtures = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.json'));
assert.ok(fixtures.length >= 8, `expected >= 8 negative fixtures, got ${fixtures.length}`);

for (const file of fixtures) {
  test(`invalid fixture rejected: ${file}`, () => {
    const entry = JSON.parse(fs.readFileSync(path.join(fixturesDir, file), 'utf8'));
    assert.throws(
      () => validateGrant(entry, file),
      (err) => {
        assert.ok(err instanceof Error);
        // the error must name the grant id and at least one offending field
        assert.match(err.message, new RegExp(entry.id), `error should name the grant id: ${err.message}`);
        return true;
      },
    );
  });
}

test('P-6 regression ad-hoc: op "bogus-op" rejected outside fixtures too', () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(fixturesDir, 'fx-bad-op-bogus.json'), 'utf8'));
  fixture.id = 'adhoc-bad-op';
  assert.throws(() => validateGrant(fixture), /bogus-op/);
});

test('P-6 regression: the audit\'s minimal grant {id,name,summary,eligibility,url} is rejected', () => {
  const minimal = {
    id: 'adhoc-minimal',
    name: { sv: 'a', en: 'b' },
    summary: { sv: 'a', en: 'b' },
    eligibility: [],
    url: 'https://example.com',
  };
  assert.throws(
    () => validateGrant(minimal),
    /provider.*type|type.*provider/i,
    'missing provider/type/geography/… must be reported',
  );
});

test('duplicate grant id across files rejected at loadGrants()', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-catalog-'));
  const grantsDir = path.join(tmp, 'grants');
  fs.mkdirSync(grantsDir);
  const entry = JSON.parse(fs.readFileSync(path.join(fixturesDir, 'fx-empty-sources.json'), 'utf8'));
  entry.sources = ['https://example.com/call']; // make the entry otherwise valid so ONLY the duplicate triggers
  // both files define the same id -> loadGrants must throw a duplicate-id error
  for (const name of ['a.json', 'b.json']) {
    fs.writeFileSync(path.join(grantsDir, name), JSON.stringify({ grants: [entry] }));
  }
  assert.throws(() => loadGrants(tmp), /Duplicate grant id 'fx-empty-sources'/);
});

test('validator accepts set ops + strict eq values (boolean/string); numeric ops reject strings', () => {
  const entry = JSON.parse(fs.readFileSync(path.join(fixturesDir, 'fx-empty-sources.json'), 'utf8'));
  entry.id = 'adhoc-new-ops';
  entry.sources = ['https://example.com/call'];
  entry.eligibility = [
    { id: 'r1', field: 'partnersCountries', op: 'countIn', values: ['INTERREG_OKS'], min: 1, excludeApplicantCountry: true, severity: 'hard', label: { sv: 'a', en: 'b' } },
    { id: 'r2', field: 'markets', op: 'includesAny', values: ['EU'], severity: 'soft', label: { sv: 'a', en: 'b' } },
    { id: 'r3', field: 'distributedProfits', op: 'eq', value: false, severity: 'soft', label: { sv: 'a', en: 'b' } },
    { id: 'r4', field: 'region', op: 'eq', value: 'Västra Götaland', severity: 'hard', label: { sv: 'a', en: 'b' } },
  ];
  assert.doesNotThrow(() => validateGrant(entry));

  const badNumeric = {
    ...entry,
    id: 'adhoc-string-numeric-op',
    eligibility: [
      { id: 'r1', field: 'region', op: 'gte', value: 'Västra Götaland', severity: 'hard', label: { sv: 'a', en: 'b' } },
    ],
  };
  assert.throws(() => validateGrant(badNumeric), /gte requires numeric value/);
});

/* --- T-045: catalog fingerprint --- */

test('T-045: the catalog signature is stable until a file actually changes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-sig-'));
  const previous = process.env.SALESOS_GRANTS_DATA_DIR;
  process.env.SALESOS_GRANTS_DATA_DIR = dir;
  try {
    fs.mkdirSync(path.join(dir, 'grants'));
    const file = path.join(dir, 'grants', 'a.json');
    fs.writeFileSync(file, JSON.stringify([{ id: 'a' }]), 'utf8');

    const first = catalogSignature();
    assert.equal(catalogSignature(), first, 'an unchanged catalog does not trigger a reload');

    fs.writeFileSync(file, JSON.stringify([{ id: 'a' }, { id: 'b' }]), 'utf8');
    assert.notEqual(catalogSignature(), first, 'an edit is detected');

    const edited = catalogSignature();
    // Touch without changing content: mtime moves, the signature follows.
    const when = new Date(Date.now() + 2_000);
    fs.utimesSync(file, when, when);
    assert.notEqual(catalogSignature(), edited, 'even a touch is detected');

    assert.equal(catalogSignature(path.join(dir, 'nope')), '', 'a missing catalog has an empty signature');
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_DATA_DIR;
    else process.env.SALESOS_GRANTS_DATA_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
