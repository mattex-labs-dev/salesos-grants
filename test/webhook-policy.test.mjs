/**
 * T-032b: outbound webhook target policy (IP / metadata blocking).
 *
 * `POST /v1/webhooks` accepts any absolute `http(s)` URL and `fireDispatch()`
 * then makes the *server* contact it — a server-side request forgery primitive
 * inside a host network. The host allowlist shipped in T-041; this suite covers
 * the second half: classification of the resolved address, the policy switch
 * (default OFF), the subscription pre-check, and the dispatch guard.
 *
 * The strongest assertion here is not "the request failed" but "no request was
 * attempted": a spy fetch proves the blocked path never reaches the network.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as http from 'node:http';
import { fileURLToPath } from 'node:url';
import {
  WEBHOOK_IP_POLICIES,
  WEBHOOK_IP_POLICY_ENV_VAR,
  describeWebhookIpPolicy,
  invalidCapabilityValues,
  parseWebhookIpPolicy,
  resolveWebhookIpPolicy,
} from '../lib/capabilities.js';
import { checkWebhookTarget, classifyAddress, isIpLiteral } from '../lib/engine/webhook-policy.js';
import { fireDispatch } from '../lib/engine/dispatch.js';
import { createServer } from '../lib/api/server.js';
import { loadGrants } from '../lib/catalog.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const grants = loadGrants();
const FIXED_NOW = '2026-09-11T12:00:00Z';
const FIXED_NOW_DATE = new Date(FIXED_NOW);
const POLICY_VAR = WEBHOOK_IP_POLICY_ENV_VAR;

const ORIGINAL = {
  runtimeDir: process.env.SALESOS_GRANTS_RUNTIME_DIR,
  policy: process.env[POLICY_VAR],
  hosts: process.env.SALESOS_GRANTS_WEBHOOK_HOSTS,
};
let tmpRoot;

before(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-hookpol-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
});

after(() => {
  for (const [key, value] of [
    ['SALESOS_GRANTS_RUNTIME_DIR', ORIGINAL.runtimeDir],
    [POLICY_VAR, ORIGINAL.policy],
    ['SALESOS_GRANTS_WEBHOOK_HOSTS', ORIGINAL.hosts],
  ]) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

const request = (targetPort, method, requestPath, payload) =>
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

async function withServer(options, run) {
  const instance = createServer(options);
  await new Promise((resolve) => instance.listen(0, '127.0.0.1', resolve));
  try {
    return await run(instance.address().port);
  } finally {
    await new Promise((resolve) => instance.close(resolve));
  }
}

// ------------------------------------------------------------- classification

test('T-032b: blocked ranges are recognised, including the metadata endpoint', () => {
  const blocked = {
    '0.0.0.0': 'unspecified',
    '10.1.2.3': 'private',
    '100.64.0.1': 'cgnat',
    '100.127.255.254': 'cgnat',
    '127.0.0.1': 'loopback',
    '169.254.169.254': 'metadata',
    '169.254.0.1': 'link-local',
    '172.16.0.1': 'private',
    '172.31.255.254': 'private',
    '192.0.0.1': 'reserved',
    '192.0.2.5': 'documentation',
    '192.168.1.1': 'private',
    '198.18.0.1': 'benchmarking',
    '198.51.100.7': 'documentation',
    '203.0.113.9': 'documentation',
    '224.0.0.1': 'multicast',
    '240.0.0.1': 'reserved',
    '255.255.255.255': 'reserved',
  };
  for (const [address, category] of Object.entries(blocked)) {
    const verdict = classifyAddress(address);
    assert.equal(verdict.blocked, true, `${address} must be blocked`);
    assert.equal(verdict.category, category, `${address} category`);
    assert.ok(verdict.reason.length > 0, `${address} needs a reason`);
  }
});

test('T-032b: public addresses and near-misses are not blocked', () => {
  const allowed = [
    '1.1.1.1', '8.8.8.8', '93.184.216.34', '11.0.0.1', '126.255.255.254',
    '128.0.0.1', '172.15.255.255', '172.32.0.1', '100.63.255.255', '100.128.0.1',
    '169.253.255.255', '192.0.1.1', '192.167.255.255', '192.169.0.1', '223.255.255.255',
  ];
  for (const address of allowed) {
    const verdict = classifyAddress(address);
    assert.equal(verdict.blocked, false, `${address} must stay reachable`);
    assert.equal(verdict.category, 'public');
  }
});

test('T-032b: IPv6 ranges, and IPv4 hidden inside an IPv6 literal, are blocked', () => {
  const blocked = {
    '::': 'unspecified',
    '::1': 'loopback',
    'fc00::1': 'unique-local',
    'fd12:3456::1': 'unique-local',
    'fd00:ec2::254': 'metadata',
    'fe80::1': 'link-local',
    'fe80::1%eth0': 'link-local',
    'ff02::1': 'multicast',
    '2001:db8::1': 'documentation',
    '2001:1::1': 'reserved',
    '2001:1ff::1': 'reserved',
    '3fff:0fff::1': 'documentation',
    '5f00::1': 'reserved',
    '64:ff9b:1::c0a8:101': 'reserved',
    '100::1': 'reserved',
    '100:0:0:1::1': 'reserved',
    '::192.168.1.1': 'reserved',
    '::ffff:127.0.0.1': 'loopback',
    '::ffff:10.0.0.1': 'private',
    '::ffff:a9fe:a9fe': 'metadata',
    '64:ff9b::169.254.169.254': 'metadata',
    '2002:7f00:1::': 'loopback',
    'not-an-address': 'invalid',
  };
  for (const [address, category] of Object.entries(blocked)) {
    const verdict = classifyAddress(address);
    assert.equal(verdict.blocked, true, `${address} must be blocked`);
    assert.equal(verdict.category, category, `${address} category`);
  }
  for (const address of ['2606:4700:4700::1111', '2001:200::1', '2001:4860:4860::8888', '::ffff:8.8.8.8', '2a00:1450:4001:80e::200e', '2002:0808:0808::']) {
    assert.equal(classifyAddress(address).blocked, false, `${address} must stay reachable`);
  }
  assert.equal(isIpLiteral('8.8.8.8'), true);
  assert.equal(isIpLiteral('::1'), true);
  assert.equal(isIpLiteral('example.com'), false);
});

// ------------------------------------------------------------------- the switch

test('T-032b: the policy switch is OFF by default and fails closed on a typo', () => {
  assert.deepEqual([...WEBHOOK_IP_POLICIES], ['off', 'block-private']);
  assert.equal(POLICY_VAR, 'SALESOS_GRANTS_WEBHOOK_IP_POLICY');
  assert.equal(resolveWebhookIpPolicy({}), 'off');
  assert.equal(resolveWebhookIpPolicy({ [POLICY_VAR]: '' }), 'off');
  assert.equal(resolveWebhookIpPolicy({ [POLICY_VAR]: 'OFF' }), 'off');
  assert.equal(resolveWebhookIpPolicy({ [POLICY_VAR]: ' block-private ' }), 'block-private');
  assert.equal(resolveWebhookIpPolicy({ [POLICY_VAR]: 'BLOCK-PRIVATE' }), 'block-private');

  const typo = parseWebhookIpPolicy('strict');
  assert.deepEqual(typo, { value: 'off', invalid: true }, 'an unknown policy must not silently enable blocking');
  assert.equal(resolveWebhookIpPolicy({ [POLICY_VAR]: 'strict' }), 'off');
  const reported = describeWebhookIpPolicy({ [POLICY_VAR]: 'strict' });
  assert.equal(reported.invalid, true);
  assert.equal(reported.envVar, POLICY_VAR);
  assert.deepEqual(invalidCapabilityValues({ [POLICY_VAR]: 'strict' }), [
    { name: 'webhookIpPolicy', envVar: POLICY_VAR, raw: 'strict' },
  ]);
  assert.deepEqual(invalidCapabilityValues({}), []);
});

// --------------------------------------------------------------- the decision

test('T-032b: policy off keeps the old behaviour and never resolves', async () => {
  let resolved = 0;
  const resolver = async () => {
    resolved += 1;
    return ['10.0.0.5'];
  };
  const off = await checkWebhookTarget('http://internal.local/hook', { policy: 'off', resolver });
  assert.deepEqual(off, { allowed: true });
  assert.equal(resolved, 0, 'policy off must not do DNS');
});

test('T-032b: an allow-listed host is exempt; everything else is resolved and checked', async () => {
  const resolver = async (hostname) => {
    if (hostname === 'evil.example.com') return ['169.254.169.254'];
    if (hostname === 'mixed.example.com') return ['93.184.216.34', '10.0.0.5'];
    if (hostname === 'good.example.com') return ['93.184.216.34', '2606:4700:4700::1111'];
    throw new Error('ENOTFOUND');
  };
  const options = { policy: 'block-private', resolver };

  const allowed = await checkWebhookTarget('https://good.example.com/hook', options);
  assert.equal(allowed.allowed, true);
  assert.deepEqual(allowed.addresses, ['93.184.216.34', '2606:4700:4700::1111']);

  const metadata = await checkWebhookTarget('https://evil.example.com/hook', options);
  assert.equal(metadata.allowed, false);
  assert.match(metadata.reason, /169\.254\.169\.254 \(cloud metadata endpoint/);
  assert.match(metadata.reason, /SALESOS_GRANTS_WEBHOOK_HOSTS/, 'the refusal must say how to allow it on purpose');

  const mixed = await checkWebhookTarget('https://mixed.example.com/hook', options);
  assert.equal(mixed.allowed, false, 'one blocked address is enough — the connection may pick it');
  assert.equal(mixed.blocked.length, 1);

  const unresolvable = await checkWebhookTarget('https://gone.example.com/hook', options);
  assert.equal(unresolvable.allowed, false, 'fail closed when DNS fails while the policy is on');
  assert.match(unresolvable.reason, /could not resolve gone\.example\.com/);

  const literal = await checkWebhookTarget('http://169.254.169.254/latest/meta-data/', options);
  assert.equal(literal.allowed, false, 'an IP literal needs no DNS');

  const exempt = await checkWebhookTarget('http://internal.local/hook', {
    ...options,
    allowlist: ['internal.local'],
  });
  assert.deepEqual(exempt, { allowed: true });

  const empty = await checkWebhookTarget('https://empty.example.com/hook', {
    policy: 'block-private',
    resolver: async () => [],
  });
  assert.equal(empty.allowed, false);
  assert.match(empty.reason, /resolved to no address/);

  const slow = await checkWebhookTarget('https://slow.example.com/hook', {
    policy: 'block-private',
    timeoutMs: 1,
    resolver: () => new Promise(() => {}),
  });
  assert.equal(slow.allowed, false, 'a hanging resolver must not hang the request');
  assert.match(slow.reason, /timed out/);
});

// -------------------------------------------------------- dispatch enforcement

test('T-032b: a blocked target is never contacted (no request is attempted)', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return { ok: true, status: 200 };
  };
  const previews = [
    { hookId: 'hook-blocked', url: 'http://169.254.169.254/latest/meta-data/', thresholdDays: 14, reminders: [{ grantId: 'eurostars', windowOpen: true }], dedupKeys: ['k1'], alreadyDelivered: [] },
    { hookId: 'hook-allowed', url: 'https://good.example.com/hook', thresholdDays: 14, reminders: [{ grantId: 'eurostars', windowOpen: true }], dedupKeys: ['k2'], alreadyDelivered: [] },
  ];
  const sent = await fireDispatch(previews, {
    fetchImpl,
    guard: async (url) => (url.includes('169.254.169.254')
      ? { allowed: false, reason: 'blocked by test policy' }
      : { allowed: true }),
  });

  assert.deepEqual(calls, ['https://good.example.com/hook'], 'only the allowed hook may be contacted');
  const blocked = sent.find((r) => r.hookId === 'hook-blocked');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'blocked: blocked by test policy');
  assert.deepEqual(blocked.delivered, []);
  const allowed = sent.find((r) => r.hookId === 'hook-allowed');
  assert.equal(allowed.ok, true);
  assert.deepEqual(allowed.delivered, ['k2']);
});

test('T-032b: without a guard, dispatch behaves exactly as before', async () => {
  const calls = [];
  const sent = await fireDispatch(
    [{ hookId: 'h', url: 'http://127.0.0.1:9/hook', thresholdDays: 14, reminders: [{ grantId: 'x', windowOpen: true }], dedupKeys: ['k'], alreadyDelivered: [] }],
    { fetchImpl: async (url) => { calls.push(url); return { ok: true, status: 200 }; } },
  );
  assert.deepEqual(calls, ['http://127.0.0.1:9/hook']);
  assert.equal(sent[0].ok, true);
});

// -------------------------------------------------------- API integration

test('T-032b: the subscription pre-check refuses a blocked target with the policy on', async () => {
  process.env[POLICY_VAR] = 'block-private';
  try {
    await withServer({ webhookResolver: async (host) => (host === 'hooks.example.com' ? ['93.184.216.34'] : ['10.1.2.3']) }, async (p) => {
      const metadata = await request(p, 'POST', '/v1/webhooks', { url: 'http://169.254.169.254/latest/meta-data' });
      assert.equal(metadata.status, 400);
      assert.match(JSON.parse(metadata.body).error, /webhook target refused/);
      assert.equal(JSON.parse(metadata.body).policy, 'block-private');

      const internal = await request(p, 'POST', '/v1/webhooks', { url: 'http://internal.local/hook' });
      assert.equal(internal.status, 400);
      assert.match(JSON.parse(internal.body).error, /10\.1\.2\.3/);

      const publicTarget = await request(p, 'POST', '/v1/webhooks', { url: 'https://hooks.example.com/hook', thresholdDays: 14 });
      assert.equal(publicTarget.status, 201);
      assert.equal(JSON.parse(publicTarget.body).url, 'https://hooks.example.com/hook');

      const report = JSON.parse((await request(p, 'GET', '/health')).body);
      assert.equal(report.webhookIpPolicy, 'block-private');
    });
  } finally {
    delete process.env[POLICY_VAR];
  }
});

test('T-032b: policy off leaves the subscription surface unchanged', async () => {
  await withServer({ webhookResolver: async () => ['10.1.2.3'] }, async (p) => {
    const created = await request(p, 'POST', '/v1/webhooks', { url: 'http://127.0.0.1:9/hook' });
    assert.equal(created.status, 201, 'no policy ⇒ no new restriction');
    const report = JSON.parse((await request(p, 'GET', '/health')).body);
    assert.equal(report.webhookIpPolicy, 'off');
  });
});

test('T-032b: an operator allowlist is an explicit exemption', async () => {
  process.env[POLICY_VAR] = 'block-private';
  process.env.SALESOS_GRANTS_WEBHOOK_HOSTS = 'internal.local';
  try {
    await withServer({ webhookResolver: async () => ['10.1.2.3'] }, async (p) => {
      const exempt = await request(p, 'POST', '/v1/webhooks', { url: 'http://internal.local/hook' });
      assert.equal(exempt.status, 201, 'a named internal host is intended');

      const other = await request(p, 'POST', '/v1/webhooks', { url: 'http://other.local/hook' });
      assert.equal(other.status, 400, 'the allowlist also restricts hosts (T-041)');

      const literal = await request(p, 'POST', '/v1/webhooks', { url: 'http://10.9.9.9/hook' });
      assert.equal(literal.status, 400);
    });
  } finally {
    delete process.env[POLICY_VAR];
    delete process.env.SALESOS_GRANTS_WEBHOOK_HOSTS;
  }
});

test('T-032b: dispatch refuses a stored private target when the policy is on', async () => {
  // Isolated runtime dir: this test asserts on the dispatch result, so it must
  // not see hooks created by earlier tests in this file.
  const sharedDir = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'isolated-runtime');

  // Server A (policy off) stores a private target, as it could before T-032b.
  delete process.env[POLICY_VAR];
  await withServer({}, async (p) => {
    const created = await request(p, 'POST', '/v1/webhooks', { url: 'http://127.0.0.1:9/hook', thresholdDays: 365 });
    assert.equal(created.status, 201);
  });

  // Server B (policy on) must not contact it, and must say why.
  process.env[POLICY_VAR] = 'block-private';
  try {
    await withServer(
      { webhookResolver: async () => ['93.184.216.34'], capabilities: { liveDispatch: true } },
      async (p) => {
        const preview = await request(p, 'GET', '/v1/reminders/dispatch');
        assert.equal(preview.status, 200);

        const dispatch = await request(p, 'POST', '/v1/reminders/dispatch', { dryRun: false });
        assert.equal(dispatch.status, 200);
        const body = JSON.parse(dispatch.body);
        assert.equal(body.sent.length, 1, 'only the stored hook is dispatched to');
        assert.equal(body.sent[0].url, 'http://127.0.0.1:9/hook');
        assert.equal(body.sent[0].ok, false);
        assert.match(body.sent[0].error, /^blocked: /, 'the refusal is reported, not masked as a network error');
        assert.match(body.sent[0].error, /loopback/);
      },
    );
  } finally {
    delete process.env[POLICY_VAR];
    process.env.SALESOS_GRANTS_RUNTIME_DIR = sharedDir;
  }
});

test('T-032b: the dispatch preview still works under the policy', async () => {
  process.env[POLICY_VAR] = 'block-private';
  try {
    await withServer({ webhookResolver: async () => ['93.184.216.34'] }, async (p) => {
      const preview = await request(p, 'GET', '/v1/reminders/dispatch');
      assert.equal(preview.status, 200);
      const body = JSON.parse(preview.body);
      assert.equal(body.dryRun, true);
      assert.ok(Array.isArray(body.payloads), 'preview stays a read-only view');
    });
  } finally {
    delete process.env[POLICY_VAR];
  }
  void grants;
  void FIXED_NOW_DATE;
  void ROOT;
});
