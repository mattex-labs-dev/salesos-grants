/**
 * T-051: capability flags — default OFF, fail closed, observable.
 *
 * HD-014's reservations require `SALESOS_GRANTS_*_ENABLED` flags to exist and be
 * OFF until the host contract is wired. These tests pin the three properties a
 * deployment depends on: an unset or mistyped flag can never enable anything,
 * a disabled path fails with an error that names the variable, and the HTTP
 * layer keeps its standalone behaviour byte-for-byte when the flags are absent.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as http from 'node:http';
import { fileURLToPath } from 'node:url';
import {
  CAPABILITY_ENV_VARS,
  CAPABILITY_NAMES,
  CapabilityDisabledError,
  assertCapability,
  capabilityState,
  describeCapabilities,
  invalidCapabilityValues,
  isHostMode,
  parseCapabilityValue,
  requireCapability,
  resolveCapabilities,
} from '../lib/capabilities.js';
import { createServer } from '../lib/api/server.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const exampleSme = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'data', 'companies', 'example-sme.json'), 'utf8'),
);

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
let runtimeDir;

before(async () => {
  runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-caps-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = runtimeDir;
});

after(() => {
  if (ORIGINAL_RUNTIME_DIR === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
  else process.env.SALESOS_GRANTS_RUNTIME_DIR = ORIGINAL_RUNTIME_DIR;
  fs.rmSync(runtimeDir, { recursive: true, force: true });
});

const send = (method, targetPort, requestPath, payload) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: targetPort, path: requestPath, method, headers: { 'Content-Type': 'application/json' } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      },
    );
    req.on('error', reject);
    req.end(payload === undefined ? undefined : JSON.stringify(payload));
  });

const get = (targetPort, requestPath, headers = {}) =>
  new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: targetPort, path: requestPath, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
  });

/** Boot one server in this process; `options` is passed to createServer. */
async function withServer(options, run) {
  const instance = createServer(options);
  await new Promise((resolve) => instance.listen(0, '127.0.0.1', resolve));
  const instancePort = instance.address().port;
  try {
    return await run(instancePort);
  } finally {
    await new Promise((resolve) => instance.close(resolve));
  }
}

test('T-051: every flag is OFF when the environment is empty', () => {
  assert.deepEqual(resolveCapabilities({}), {
    hostAdapter: false,
    runtimeWrites: false,
    liveDispatch: false,
  });
  const states = describeCapabilities({});
  assert.equal(states.length, CAPABILITY_NAMES.length);
  for (const state of states) {
    assert.equal(state.enabled, false);
    assert.equal(state.value, 'unset');
    assert.equal(state.envVar, CAPABILITY_ENV_VARS[state.name]);
  }
  assert.equal(isHostMode(resolveCapabilities({})), false);
});

test('T-051: parsing is strict — only an explicit truthy value enables', () => {
  for (const raw of ['1', 'true', 'TRUE', ' yes ', 'Yes']) {
    assert.equal(capabilityState('hostAdapter', { [CAPABILITY_ENV_VARS.hostAdapter]: raw }).enabled, true, raw);
  }
  for (const raw of ['0', 'false', 'no', 'FALSE']) {
    const state = capabilityState('hostAdapter', { [CAPABILITY_ENV_VARS.hostAdapter]: raw });
    assert.equal(state.enabled, false, raw);
    assert.equal(state.value, 'disabled', raw);
  }
  for (const raw of [undefined, '', '   ']) {
    assert.equal(parseCapabilityValue(raw), 'unset', String(raw));
  }
  for (const raw of ['maybe', 'enabled', '2', 'on', 'y']) {
    assert.equal(parseCapabilityValue(raw), 'invalid', raw);
    // Invalid is disabled: a typo must never open a host-facing path.
    assert.equal(capabilityState('hostAdapter', { [CAPABILITY_ENV_VARS.hostAdapter]: raw }).enabled, false, raw);
  }
});

test('T-051: a disabled capability fails loudly and names the variable', () => {
  const err = errored(() => requireCapability('hostAdapter', {}));
  assert.ok(err instanceof CapabilityDisabledError);
  assert.equal(err.code, 'CAPABILITY_DISABLED');
  assert.equal(err.status, 403);
  assert.equal(err.capability, 'hostAdapter');
  assert.equal(err.envVar, 'SALESOS_GRANTS_HOST_ADAPTER_ENABLED');
  assert.match(err.message, /SALESOS_GRANTS_HOST_ADAPTER_ENABLED=1/);

  assert.throws(() => requireCapability('liveDispatch', { SALESOS_GRANTS_LIVE_DISPATCH_ENABLED: 'maybe' }),
    CapabilityDisabledError);
  requireCapability('runtimeWrites', { SALESOS_GRANTS_RUNTIME_WRITES_ENABLED: '1' }); // must not throw

  assertCapability('hostAdapter', { hostAdapter: true, runtimeWrites: false, liveDispatch: false });
  assert.throws(
    () => assertCapability('runtimeWrites', { hostAdapter: true, runtimeWrites: false, liveDispatch: false }),
    CapabilityDisabledError,
  );
});

test('T-051: a mistyped flag is reported as invalid instead of silently ignored', () => {
  const env = {
    SALESOS_GRANTS_HOST_ADAPTER_ENABLED: 'maybe',
    SALESOS_GRANTS_LIVE_DISPATCH_ENABLED: '1',
  };
  assert.deepEqual(invalidCapabilityValues(env), [
    { name: 'hostAdapter', envVar: 'SALESOS_GRANTS_HOST_ADAPTER_ENABLED', raw: 'maybe' },
  ]);
  assert.deepEqual(invalidCapabilityValues({}), []);
  assert.deepEqual(resolveCapabilities(env), {
    hostAdapter: false,
    runtimeWrites: false,
    liveDispatch: true,
  });
});

test('T-056: standalone keeps local writes but requires explicit capability for a real dispatch', async () => {
  await withServer({}, async (p) => {
    const created = await send('POST', p, '/v1/companies', exampleSme);
    assert.equal(created.status, 201, 'standalone profile writes stay available');

    const health = await get(p, '/health');
    assert.equal(health.status, 200);
    const report = JSON.parse(health.body);
    assert.equal(report.hostMode, false);
    assert.deepEqual(report.capabilities, { hostAdapter: false, runtimeWrites: false, liveDispatch: false });
    assert.deepEqual(report.invalidCapabilityValues, []);
    assert.equal(report.capabilityEnvVars.hostAdapter, 'SALESOS_GRANTS_HOST_ADAPTER_ENABLED');

    // Preview remains safe and available; only a real external send is guarded.
    assert.equal((await send('POST', p, '/v1/reminders/dispatch', { dryRun: true })).status, 200);
    const dispatch = await send('POST', p, '/v1/reminders/dispatch', { dryRun: false });
    assert.equal(dispatch.status, 403);
    const body = JSON.parse(dispatch.body);
    assert.equal(body.code, 'CAPABILITY_DISABLED');
    assert.equal(body.capability, 'liveDispatch');
    assert.equal(body.envVar, 'SALESOS_GRANTS_LIVE_DISPATCH_ENABLED');
  });

  await withServer({ capabilities: { liveDispatch: true } }, async (p) => {
    const dispatch = await send('POST', p, '/v1/reminders/dispatch', { dryRun: false });
    assert.equal(dispatch.status, 200, 'the explicitly enabled standalone path can still dispatch');
  });
});

test('T-051: host mode refuses the local write surface unless it is enabled', async () => {
  await withServer({ capabilities: { hostAdapter: true } }, async (p) => {
    const profile = await send('POST', p, '/v1/companies', exampleSme);
    assert.equal(profile.status, 403);
    const body = JSON.parse(profile.body);
    assert.equal(body.code, 'CAPABILITY_DISABLED');
    assert.equal(body.capability, 'runtimeWrites');
    assert.equal(body.envVar, 'SALESOS_GRANTS_RUNTIME_WRITES_ENABLED');

    assert.equal((await send('PUT', p, '/v1/companies/example-sme', exampleSme)).status, 403);
    assert.equal((await send('POST', p, '/v1/applications', { companyId: 'example-sme', grantId: 'eurostars' })).status, 403);
    assert.equal((await send('PATCH', p, '/v1/applications/app-1', { status: 'drafting' })).status, 403);
    assert.equal((await send('DELETE', p, '/v1/applications/app-1')).status, 403);
    assert.equal((await send('POST', p, '/v1/webhooks', { url: 'https://example.com/hook' })).status, 403);
    assert.equal((await send('DELETE', p, '/v1/webhooks/hook-1')).status, 403);

    // Reads stay available: the host still needs the engine.
    const match = await send('POST', p, '/v1/match', { company: exampleSme, lang: 'sv' });
    assert.equal(match.status, 200);

    // Dispatch: preview is free, a real send is guarded.
    assert.equal((await send('POST', p, '/v1/reminders/dispatch', { dryRun: true })).status, 200);
    const sent = await send('POST', p, '/v1/reminders/dispatch', { dryRun: false });
    assert.equal(sent.status, 403);
    const sentBody = JSON.parse(sent.body);
    assert.equal(sentBody.code, 'CAPABILITY_DISABLED');
    assert.equal(sentBody.envVar, 'SALESOS_GRANTS_LIVE_DISPATCH_ENABLED');

    const health = JSON.parse((await get(p, '/health')).body);
    assert.equal(health.hostMode, true);
    assert.deepEqual(health.capabilities, { hostAdapter: true, runtimeWrites: false, liveDispatch: false });
  });
});

test('T-051: an explicit runtime-writes / live-dispatch flag opens only that path', async () => {
  await withServer({ capabilities: { hostAdapter: true, runtimeWrites: true } }, async (p) => {
    const created = await send('POST', p, '/v1/companies', exampleSme);
    assert.equal(created.status, 201, 'runtime writes explicitly allowed');
    assert.equal((await send('POST', p, '/v1/reminders/dispatch', { dryRun: false })).status, 403,
      'live dispatch still needs its own flag');
  });

  await withServer({ capabilities: { hostAdapter: true, liveDispatch: true } }, async (p) => {
    assert.equal((await send('POST', p, '/v1/companies', exampleSme)).status, 403,
      'runtime writes still need their own flag');
    assert.equal((await send('POST', p, '/v1/reminders/dispatch', { dryRun: false })).status, 200);
  });
});

test('T-051: a mistyped environment value shows up in /health', async () => {
  process.env.SALESOS_GRANTS_RUNTIME_WRITES_ENABLED = 'nope';
  try {
    await withServer({ capabilities: { hostAdapter: true } }, async (p) => {
      const report = JSON.parse((await get(p, '/health')).body);
      assert.deepEqual(report.invalidCapabilityValues, [
        { name: 'runtimeWrites', envVar: 'SALESOS_GRANTS_RUNTIME_WRITES_ENABLED', raw: 'nope' },
      ]);
      assert.equal(report.capabilities.runtimeWrites, false);
      assert.equal((await send('POST', p, '/v1/companies', exampleSme)).status, 403);
    });
  } finally {
    delete process.env.SALESOS_GRANTS_RUNTIME_WRITES_ENABLED;
  }
});

test('T-051: /v1/contract reports the descriptor, digest and effective flags', async () => {
  const { buildHostContractDescriptor, contractDigest } = await import('../lib/host/contract.js');
  await withServer({ capabilities: { hostAdapter: true } }, async (p) => {
    const res = await get(p, '/v1/contract');
    assert.equal(res.status, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.contractId, 'salesos-grants.host-adapter');
    assert.equal(body.contractVersion, '1.0.0');
    assert.equal(body.digest, contractDigest(buildHostContractDescriptor()));
    assert.deepEqual(body.capabilities, { hostAdapter: true, runtimeWrites: false, liveDispatch: false });
    assert.deepEqual(body.operations.map((o) => o.id), ['match', 'draft', 'reminders', 'completeness', 'aid', 'strategy']);
  });
});

test('T-051: /v1/contract sits behind the same shared secret as the rest of /v1', async () => {
  await withServer({ apiKey: 'secret-key' }, async (p) => {
    assert.equal((await get(p, '/v1/contract')).status, 401);
    assert.equal((await get(p, '/v1/contract', { 'x-api-key': 'secret-key' })).status, 200);
  });
});
