/**
 * T-051: the stateless host adapter port.
 *
 * The port is the boundary a host product (SalesOS, PropertyX, LegalOS) programs
 * against instead of importing engine internals. Three properties are worth more
 * than coverage numbers here:
 *
 * 1. **Fail closed** — without the capability flag there is no port at all.
 * 2. **No drift** — the in-process port and the HTTP sidecar return the *same*
 *    answer for the same input, so a host can change deployment mode freely.
 * 3. **Stateless** — the port keeps working while the local runtime store is
 *    unreadable, and calling it writes nothing. That is the difference between a
 *    library boundary and a silent second CRM.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadGrants } from '../lib/catalog.js';
import { createHostAdapter } from '../lib/host/adapter.js';
import { HOST_CONTRACT_OPERATIONS } from '../lib/host/contract.js';
import { CapabilityDisabledError } from '../lib/capabilities.js';
import { createServer } from '../lib/api/server.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXED_NOW = new Date('2026-09-11T12:00:00Z');
const grants = loadGrants();
const exampleSme = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'companies', 'example-sme.json'), 'utf8'),
);
const sparseCompany = { id: 'sparse-co', name: 'Sparse Co', country: 'SE' };

const ENABLED = { SALESOS_GRANTS_HOST_ADAPTER_ENABLED: '1' };

/** Capture what a call throws (`assert.throws` itself returns nothing). */
function errored(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected the call to throw');
}

const ORIGINAL_RUNTIME_DIR = process.env.SALESOS_GRANTS_RUNTIME_DIR;
let tmpRoot;

before(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-host-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
});

after(() => {
  if (ORIGINAL_RUNTIME_DIR === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
  else process.env.SALESOS_GRANTS_RUNTIME_DIR = ORIGINAL_RUNTIME_DIR;
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

const post = (targetPort, requestPath, payload) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: targetPort, path: requestPath, method: 'POST', headers: { 'Content-Type': 'application/json' } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      },
    );
    req.on('error', reject);
    req.end(payload === undefined ? undefined : JSON.stringify(payload));
  });

async function withServer(options, run) {
  const instance = createServer(options);
  await new Promise((resolve) => instance.listen(0, '127.0.0.1', resolve));
  try {
    return await run(instance.address().port);
  } finally {
    await new Promise((resolve) => instance.close(resolve));
  }
}

test('T-051: the port does not exist until the capability is enabled', () => {
  const missing = errored(() => createHostAdapter({ env: {} }));
  assert.ok(missing instanceof CapabilityDisabledError);
  assert.equal(missing.code, 'CAPABILITY_DISABLED');
  assert.match(missing.message, /SALESOS_GRANTS_HOST_ADAPTER_ENABLED/);

  assert.throws(() => createHostAdapter({ env: { SALESOS_GRANTS_HOST_ADAPTER_ENABLED: 'maybe' } }),
    CapabilityDisabledError);
  assert.throws(() => createHostAdapter({ env: { SALESOS_GRANTS_HOST_ADAPTER_ENABLED: '0' } }),
    CapabilityDisabledError);

  const adapter = createHostAdapter({ env: ENABLED, grants });
  assert.equal(adapter.contractId, 'salesos-grants.host-adapter');
  assert.equal(adapter.contractVersion, '1.0.0');
});

test('T-051: describe() reports the contract, the capabilities and the catalog source', () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  const description = adapter.describe();
  assert.equal(description.contractId, 'salesos-grants.host-adapter');
  assert.match(description.digest, /^[0-9a-f]{64}$/);
  assert.equal(description.catalogSource, 'host');
  assert.deepEqual(description.capabilities, {
    hostAdapter: true, runtimeWrites: false, liveDispatch: false,
  });
  // The advertised operations must be the contract's operations, not a
  // hand-maintained second list.
  assert.deepEqual(description.operations, HOST_CONTRACT_OPERATIONS.map((o) => o.id));

  const bundled = createHostAdapter({ env: ENABLED });
  assert.equal(bundled.describe().catalogSource, 'bundled');
  assert.equal(bundled.describe().grants, null, 'describe() must not read the catalog');
  assert.equal(bundled.match({ company: sparseCompany, now: FIXED_NOW }).matches.length, grants.length);
  assert.equal(bundled.describe().grants, grants.length);
});

test('T-051: in-process and HTTP answers are identical for the same input', async () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  const request = { company: exampleSme, lang: 'sv', now: FIXED_NOW };
  const inProcess = adapter.match(request);

  await withServer({ capabilities: { hostAdapter: true } }, async (p) => {
    const res = await post(p, `/v1/match?now=${FIXED_NOW.toISOString()}`, { company: exampleSme, lang: 'sv' });
    assert.equal(res.status, 200);
    // Deep equality, not a spot check: an Option A host must be able to switch to
    // the Option B sidecar (or back) without any change in the answers.
    assert.deepEqual(inProcess, JSON.parse(res.body));
  });
});

test('T-051: unknown facts stay unknown through the port', () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  const result = adapter.match({ company: sparseCompany, now: FIXED_NOW });
  const byId = Object.fromEntries(result.matches.map((m) => [m.grantId, m]));
  assert.equal(byId['eurostars'].status, 'needs-review', 'unknown partnership rule ≠ pass');
  assert.equal(byId['vinnova-innovativa-startups-2026'].status, 'needs-review', 'unknown size rule ≠ pass');
  assert.equal(byId['almi-finansiering'].status, 'eligible', 'no rules to know');
  assert.ok(result.followUpQuestions.length > 0, 'the host gets the questions to ask');
  assert.ok(result.followUpQuestions.every((q) => typeof q.sv === 'string' && typeof q.en === 'string'));
});

test('T-051: results are byte-stable for a pinned catalog, profile, lang and now', () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  const first = JSON.stringify(adapter.match({ company: exampleSme, lang: 'en', now: FIXED_NOW }));
  const second = JSON.stringify(adapter.match({ company: exampleSme, lang: 'en', now: FIXED_NOW }));
  assert.equal(first, second);

  const draftA = adapter.draft({ company: exampleSme, grantId: 'eurostars', lang: 'sv' });
  const draftB = adapter.draft({ company: exampleSme, grantId: 'eurostars', lang: 'sv' });
  assert.deepEqual(draftA, draftB);
  assert.equal(draftA.grantId, 'eurostars');
  assert.ok(draftA.markdown.includes('Example SME AB'), 'draft names the company');
  assert.ok(draftA.markdown.length > 200, 'draft is a real document');
});

test('T-051: the port reads no local runtime state and writes nothing', async () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  // A runtime store that exists but is unreadable: the exact failure that makes
  // the HTTP sidecar answer 500 on a match request.
  const brokenDir = path.join(tmpRoot, 'broken-runtime');
  fs.mkdirSync(brokenDir, { recursive: true });
  fs.writeFileSync(path.join(brokenDir, 'state.json'), '{ this is not json');

  process.env.SALESOS_GRANTS_RUNTIME_DIR = brokenDir;
  try {
    const result = adapter.match({ company: exampleSme, now: FIXED_NOW });
    assert.equal(result.matches.length, grants.length, 'the port survives an unreadable local store');
    assert.equal(adapter.reminders({ now: FIXED_NOW }).length > 0, true);
    assert.ok(adapter.strategy({ company: exampleSme, now: FIXED_NOW }).reportMarkdown.length > 100);

    await withServer({ capabilities: { hostAdapter: true } }, async (p) => {
      const res = await post(p, '/v1/match', { company: exampleSme, lang: 'sv' });
      assert.ok(res.status >= 500, `the API still depends on local state (got ${res.status})`);
    });
  } finally {
    process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
  }

  // Nothing was created by the port: no runtime dir, no state file.
  const untouched = path.join(tmpRoot, 'never-written');
  process.env.SALESOS_GRANTS_RUNTIME_DIR = untouched;
  try {
    createHostAdapter({ env: ENABLED, grants }).match({ company: exampleSme, now: FIXED_NOW });
    assert.equal(fs.existsSync(untouched), false, 'the port must not create runtime state');
  } finally {
    process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
  }
});

test('T-051: the host owns the pipeline rows it passes in', () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  const applications = [
    { id: 'app-host-1', companyId: exampleSme.id, grantId: 'eurostars', status: 'submitted', requestedSEK: 250_000, lang: 'sv', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  ];
  const aid = adapter.aid({ company: exampleSme, applications });
  assert.equal(aid.pipelineSEK, 250_000);
  assert.equal(aid.declaredSEK, exampleSme.stateAidLast3Years);
  assert.equal(aid.remainingSEK, aid.capSEK - aid.declaredSEK - 250_000);

  const withoutHostRows = adapter.aid({ company: exampleSme });
  assert.equal(withoutHostRows.pipelineSEK, 0, 'never falls back to the local store');

  const plan = adapter.strategy({ company: exampleSme, applications, now: FIXED_NOW });
  assert.equal(plan.companyId, exampleSme.id);
  assert.equal(plan.aid.pipelineSEK, 250_000);
  assert.ok(plan.phases.length > 0);
  assert.ok(plan.reportMarkdown.includes('Example SME AB'));
});

test('T-051: invalid input fails with the documented code and status', () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });

  const badGrant = errored(() => adapter.draft({ company: exampleSme, grantId: 'no-such-grant' }));
  assert.equal(badGrant.code, 'GRANT_NOT_FOUND');
  assert.equal(badGrant.status, 404);

  const badIdentity = errored(() => adapter.match({ company: { id: '', name: 'x', country: 'SE' } }));
  assert.equal(badIdentity.status, 400);
  assert.match(badIdentity.message, /requires non-empty string id, name and country/);

  const badFigure = errored(() => adapter.match({ company: { ...exampleSme, employees: '8' } }));
  assert.equal(badFigure.status, 400);
  assert.match(badFigure.message, /invalid company profile: employees must be a finite number/);

  const badDays = errored(() => adapter.reminders({ maxDays: 0 }));
  assert.equal(badDays.code, 'INVALID_REQUEST');
  assert.equal(badDays.status, 400);
  assert.match(badDays.message, /maxDays must be an integer between 1 and 3650/);

  // Same identity rule as the HTTP boundary, so a host cannot drift from it.
  const httpRule = errored(() => adapter.completeness({ id: 'x', name: '', country: 'SE' }));
  assert.equal(httpRule.status, 400);
});

test('T-051: reminders keep the exact catalog close date', () => {
  const adapter = createHostAdapter({ env: ENABLED, grants });
  const reminders = adapter.reminders({ maxDays: 365, now: FIXED_NOW });
  assert.ok(reminders.length > 0);
  for (const reminder of reminders) {
    assert.equal(typeof reminder.grantId, 'string');
    assert.match(reminder.closesOn ?? '', /^\d{4}-\d{2}-\d{2}$/);
  }
  const days = reminders.map((r) => r.daysToClose).filter((d) => typeof d === 'number');
  assert.deepEqual(days, [...days].sort((a, b) => a - b), 'soonest first');
});
