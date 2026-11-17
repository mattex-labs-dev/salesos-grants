/**
 * T-052: serving the console on a public host (`grants.salesos.se`).
 *
 * The Human answer to the target-host question said the sidecar is reached at
 * `grants.salesos.se`. A public hostname changes three things this suite pins
 * down without any deployment access:
 *
 *   1. the response carries a policy that fits the console and nothing else
 *      (CSP + companion headers), on every route, including errors;
 *   2. the `connect-src` origin is described from configuration or from the
 *      proxy headers — never from unvalidated input, because it is written into
 *      a header;
 *   3. HSTS is sent only when the effective origin is https.
 *
 * The browser is not available in this environment, so enforcement (what a
 * browser actually blocks) is not asserted here; the policy is asserted, and
 * the console's resource usage was verified by reading `web/` (no external
 * URLs, no eval, no inline script — see `docs/integration/T-052.md`).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as http from 'node:http';
import { randomBytes } from 'node:crypto';
import {
  DEFAULT_HSTS,
  createServer,
  configuredPublicOrigin,
  normalisePublicHost,
  normalisePublicOrigin,
  resolveServerConfig,
  securityHeaders,
  startServer,
} from '../lib/api/server.js';

const ENV_KEYS = [
  'SALESOS_GRANTS_PUBLIC_HOST',
  'SALESOS_GRANTS_PUBLIC_ORIGIN',
  'SALESOS_GRANTS_FRAME_ANCESTORS',
  'SALESOS_GRANTS_HSTS',
  'SALESOS_GRANTS_API_KEY',
  'SALESOS_GRANTS_CORS_ORIGIN',
  'SALESOS_GRANTS_WEBHOOK_IP_POLICY',
  'SALESOS_GRANTS_HOST',
  'SALESOS_GRANTS_RUNTIME_DIR',
  'PORT',
];
const PUBLIC_TEST_KEY = randomBytes(32).toString('base64url');
const ORIGINAL = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
let tmpRoot;

before(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-public-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
});

after(() => {
  for (const key of ENV_KEYS) {
    if (ORIGINAL[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL[key];
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

function clearEnv() {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
}

const get = (port, requestPath, headers = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: requestPath, method: 'GET', headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    // A regression must fail the test, not hang the suite: the malformed-Host
    // bug's symptom was a request that never received a response at all.
    req.setTimeout(2000, () => req.destroy(new Error(`no response within 2 s for ${requestPath}`)));
    req.on('error', reject);
    req.end();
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

const directives = (csp) =>
  Object.fromEntries(csp.split(';').map((part) => {
    const [name, ...rest] = part.trim().split(/\s+/);
    return [name, rest.join(' ')];
  }));

// ------------------------------------------------------------------ the policy

test('T-052: every response carries the policy — page, asset, API and error paths', async () => {
  clearEnv();
  await withServer({}, async (port) => {
    for (const route of ['/', '/app.js', '/styles.css', '/v1/stats', '/health', '/does-not-exist']) {
      const res = await get(port, route);
      const csp = res.headers['content-security-policy'];
      assert.ok(csp, `${route} must carry a Content-Security-Policy`);
      assert.equal(res.headers['x-content-type-options'], 'nosniff', route);
      assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin', route);
      assert.equal(res.headers['x-frame-options'], 'DENY', route);
      assert.equal(
        res.headers['permissions-policy'],
        'geolocation=(), microphone=(), camera=(), payment=(), usb=()',
        route,
      );
      assert.ok(res.headers['x-request-id'], `${route} keeps the correlation id (T-041)`);
    }
    // The console itself still works.
    const page = await get(port, '/');
    assert.equal(page.status, 200);
    assert.match(page.headers['content-type'], /text\/html/);
    const stats = await get(port, '/v1/stats');
    assert.equal(stats.status, 200);
  });
});

test('T-052: the policy allows the console and nothing else', async () => {
  clearEnv();
  await withServer({}, async (port) => {
    const res = await get(port, '/');
    const d = directives(res.headers['content-security-policy']);
    assert.equal(d['default-src'], "'self'");
    assert.equal(d['script-src'], "'self'", 'no inline script and no eval for scripts');
    assert.equal(d['style-src'], "'self' https://fonts.googleapis.com", 'no inline-style exemption (T-054)');
    assert.equal(d['font-src'], "'self' https://fonts.gstatic.com data:");
    assert.equal(d['img-src'], "'self' data:");
    assert.equal(d['object-src'], "'none'");
    assert.equal(d['base-uri'], "'none'");
    assert.equal(d['form-action'], "'self'");
    assert.equal(d['frame-ancestors'], "'none'");
    assert.ok(d['connect-src'].startsWith("'self'"), 'same-origin API calls stay allowed');
    assert.ok(!d['connect-src'].includes('*'), 'no wildcard origin');
    assert.ok(!/unsafe-eval/.test(res.headers['content-security-policy']));
    assert.ok(!/unsafe-inline/.test(res.headers['content-security-policy']), 'no unsafe-inline anywhere in the policy');
  });
});

test('T-052: with no configured host the origin is derived from the request', async () => {
  clearEnv();
  await withServer({}, async (port) => {
    const viaProxy = await get(port, '/health', { host: 'grants.salesos.se', 'x-forwarded-proto': 'https' });
    assert.match(directives(viaProxy.headers['content-security-policy'])['connect-src'], /https:\/\/grants\.salesos\.se/);

    const direct = await get(port, '/health');
    const directOrigin = directives(direct.headers['content-security-policy'])['connect-src'];
    assert.match(directOrigin, new RegExp(`http://127\\.0\\.0\\.1:${port}`));
  });
});

test('T-056: a public bind or declared public origin fails closed until every required control is explicit', () => {
  clearEnv();
  assert.throws(
    () => createServer({ host: '0.0.0.0' }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /API_KEY/.test(error.message),
  );
  // startServer resolves HOST before creating the server; this catches a
  // regression where an env-provided public bind bypasses createServer's check.
  process.env.SALESOS_GRANTS_HOST = '0.0.0.0';
  assert.throws(
    () => startServer({ port: 0 }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /API_KEY/.test(error.message),
  );
  delete process.env.SALESOS_GRANTS_HOST;

  const options = { publicHost: 'grants.salesos.se', apiKey: PUBLIC_TEST_KEY, corsOrigin: 'https://grants.salesos.se' };
  assert.throws(
    () => createServer({ ...options, apiKey: 'short-test-key' }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /at least 32 UTF-8 bytes/.test(error.message),
  );
  assert.throws(
    () => createServer(options),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /WEBHOOK_IP_POLICY/.test(error.message),
  );

  process.env.SALESOS_GRANTS_WEBHOOK_IP_POLICY = 'block-private';
  assert.doesNotThrow(() => createServer(options));
  assert.throws(
    () => createServer({
      publicHost: 'grants.salesos.se',
      publicOrigin: 'https://localhost',
      apiKey: PUBLIC_TEST_KEY,
      corsOrigin: 'https://localhost',
    }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /explicit HTTPS/.test(error.message),
    'a contradictory loopback origin cannot hide a declared external host',
  );

  delete process.env.SALESOS_GRANTS_CORS_ORIGIN;
  assert.throws(
    () => createServer({ publicHost: 'grants.salesos.se', apiKey: PUBLIC_TEST_KEY }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /CORS_ORIGIN/.test(error.message),
  );
});

test('T-052: a configured public host fixes the origin and turns HSTS on', async () => {
  clearEnv();
  process.env.SALESOS_GRANTS_WEBHOOK_IP_POLICY = 'block-private';
  await withServer({
    publicHost: 'grants.salesos.se',
    apiKey: PUBLIC_TEST_KEY,
    corsOrigin: 'https://grants.salesos.se',
  }, async (port) => {
    const res = await get(port, '/health', { host: '10.0.0.7:3111' });
    const csp = res.headers['content-security-policy'];
    assert.ok(csp.includes("connect-src 'self' https://grants.salesos.se"), csp);
    assert.ok(!csp.includes('10.0.0.7'), 'the internal address must not leak into the policy');
    assert.equal(res.headers['strict-transport-security'], DEFAULT_HSTS);
    assert.equal(JSON.parse(res.body).publicOrigin, 'https://grants.salesos.se');
  });
});

test('T-052: an explicit origin wins, and env/config are read the same way', async () => {
  clearEnv();
  process.env.SALESOS_GRANTS_PUBLIC_HOST = 'grants.salesos.se';
  process.env.SALESOS_GRANTS_PUBLIC_ORIGIN = 'https://grants.example.org';
  process.env.SALESOS_GRANTS_API_KEY = PUBLIC_TEST_KEY;
  process.env.SALESOS_GRANTS_CORS_ORIGIN = 'https://grants.example.org';
  process.env.SALESOS_GRANTS_WEBHOOK_IP_POLICY = 'block-private';
  const cfg = resolveServerConfig();
  assert.equal(cfg.publicHost, 'grants.salesos.se');
  assert.equal(cfg.publicOrigin, 'https://grants.example.org');
  await withServer({}, async (port) => {
    const res = await get(port, '/health');
    assert.ok(res.headers['content-security-policy'].includes("connect-src 'self' https://grants.example.org"));
    assert.equal(JSON.parse(res.body).publicOrigin, 'https://grants.example.org');
  });

  // Loopback hostnames stay http, so local runs do not claim to be secure.
  clearEnv();
  assert.equal(resolveServerConfig({ publicHost: 'localhost:3000' }).publicHost, 'localhost:3000');
  await withServer({ publicHost: 'localhost:3000' }, async (port) => {
    const res = await get(port, '/health');
    assert.ok(res.headers['content-security-policy'].includes('http://localhost:3000'));
    assert.equal(res.headers['strict-transport-security'], undefined, 'no HSTS for a plain-HTTP local host');
  });
});

test('T-052: invalid public configuration fails closed and normalized origins are canonical', async () => {
  clearEnv();
  assert.equal(normalisePublicHost('evil.test; script-src *'), undefined);
  assert.equal(normalisePublicHost('grants.salesos.se/path'), 'grants.salesos.se');
  assert.equal(normalisePublicHost('GRANTS.SalesOS.se'), 'grants.salesos.se');
  assert.equal(normalisePublicHost('https://grants.salesos.se'), 'grants.salesos.se');
  assert.equal(normalisePublicHost('grants.salesos.se:8443'), 'grants.salesos.se:8443');
  assert.equal(normalisePublicHost('   '), undefined);
  assert.equal(normalisePublicHost('a b'), undefined);
  assert.equal(normalisePublicOrigin('javascript:alert(1)'), undefined);
  assert.equal(normalisePublicOrigin('https://grants.salesos.se/'), 'https://grants.salesos.se');
  assert.equal(normalisePublicOrigin('https://grants.salesos.se:443/'), 'https://grants.salesos.se');
  assert.equal(normalisePublicOrigin('http://grants.salesos.se'), 'http://grants.salesos.se');
  assert.equal(
    configuredPublicOrigin(resolveServerConfig({ publicHost: 'grants.salesos.se:443' })),
    'https://grants.salesos.se',
    'an explicit default port compares equal to the canonical origin',
  );

  assert.throws(
    () => createServer({ publicHost: 'evil.test; script-src *' }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /PUBLIC_HOST/.test(error.message),
  );
  process.env.SALESOS_GRANTS_PUBLIC_HOST = 'grants.salesos.se';
  assert.throws(
    () => createServer({ publicHost: '' }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /PUBLIC_HOST/.test(error.message),
    'an empty explicit option cannot silently override a declared environment host',
  );
  delete process.env.SALESOS_GRANTS_PUBLIC_HOST;
  assert.throws(
    () => createServer({ publicOrigin: 'javascript:alert(1)' }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /PUBLIC_ORIGIN/.test(error.message),
  );
  assert.throws(
    () => createServer({ corsOrigin: 'https://grants.salesos.se/path' }),
    (error) => error?.code === 'PUBLIC_EXPOSURE_CONFIG_INVALID' && /CORS_ORIGIN/.test(error.message),
  );
});

test('T-052: hostile request headers cannot inject policy text', async () => {
  clearEnv();
  await withServer({}, async (port) => {
    // No configured host: the origin comes from these headers, so they are the
    // attack surface. Each attempt must fall back to a safe value.
    const injectedHost = await get(port, '/health', { host: 'evil.test; script-src *' });
    const csp1 = injectedHost.headers['content-security-policy'];
    assert.ok(!csp1.includes('evil.test'), csp1);
    assert.equal(directives(csp1)['connect-src'], "'self'", 'no origin can be derived from junk');

    const injectedForwarded = await get(port, '/health', {
      'x-forwarded-host': 'evil.test; script-src *',
      host: 'grants.salesos.se',
      'x-forwarded-proto': 'https',
    });
    const csp2 = injectedForwarded.headers['content-security-policy'];
    assert.ok(!csp2.includes('evil.test'), csp2);
    assert.ok(csp2.includes('connect-src \'self\' https://grants.salesos.se'), csp2);

    const injectedProto = await get(port, '/health', {
      host: 'grants.salesos.se',
      'x-forwarded-proto': 'https; script-src *',
    });
    const csp3 = injectedProto.headers['content-security-policy'];
    assert.ok(!csp3.includes('script-src *'), csp3);
    assert.equal(directives(csp3)['script-src'], "'self'");

    // A naked CRLF stays out of the normaliser as well.
    assert.equal(normalisePublicHost('a\r\nX-Evil: 1'), undefined);
    assert.equal(normalisePublicHost('grants.salesos.se X'), undefined);
  });
});

test('T-052: a malformed Host header is answered, not fatal (the server used to die)', async () => {
  clearEnv();
  await withServer({}, async (port) => {
    // Regression: `new URL(req.url, 'http://' + req.headers.host)` threw for a
    // malformed authority. The throw sat outside the handler's try/catch, so it
    // became an unhandled rejection: no response was sent (the client hung until
    // its own timeout) and a real server process exited with code 1. One request
    // could take the service down — measured with `node lib/cli.js server` on
    // 2026-09-18 before the fix.
    const malformed = await get(port, '/health', { host: 'evil.test; x' });
    assert.ok([200, 400].includes(malformed.status), `answered with ${malformed.status}`);
    assert.ok(malformed.headers['content-security-policy'], 'even this response carries the policy');

    // Same for a request target the parser cannot make sense of.
    const weirdTarget = await get(port, '/%zz', { host: 'grants.salesos.se' });
    assert.equal(weirdTarget.status, 404, 'a broken escape is a client mistake, not a 500');

    // And the process is still serving afterwards.
    const after = await get(port, '/health');
    assert.equal(after.status, 200);
    assert.equal((await get(port, '/v1/stats')).status, 200);
  });
});

test('T-052: HSTS can be turned off, and follows the effective origin', async () => {
  clearEnv();
  process.env.SALESOS_GRANTS_HSTS = 'off';
  process.env.SALESOS_GRANTS_WEBHOOK_IP_POLICY = 'block-private';
  await withServer({
    publicHost: 'grants.salesos.se',
    apiKey: PUBLIC_TEST_KEY,
    corsOrigin: 'https://grants.salesos.se',
  }, async (port) => {
    const res = await get(port, '/health', { 'x-forwarded-proto': 'https' });
    assert.equal(res.headers['strict-transport-security'], undefined);
  });
  clearEnv();
  process.env.SALESOS_GRANTS_HSTS = 'max-age=60';
  process.env.SALESOS_GRANTS_WEBHOOK_IP_POLICY = 'block-private';
  await withServer({
    publicHost: 'grants.salesos.se',
    apiKey: PUBLIC_TEST_KEY,
    corsOrigin: 'https://grants.salesos.se',
  }, async (port) => {
    const res = await get(port, '/health');
    assert.equal(res.headers['strict-transport-security'], 'max-age=60', 'an operator value is used as given');
  });
  clearEnv();
  // Plain HTTP request with no configured host: no HSTS, because there is no https origin yet.
  await withServer({}, async (port) => {
    const res = await get(port, '/health');
    assert.equal(res.headers['strict-transport-security'], undefined);
  });
});

test('T-052: frame-ancestors is configurable and the legacy header follows it', async () => {
  clearEnv();
  await withServer({ frameAncestors: 'https://salesos.se' }, async (port) => {
    const res = await get(port, '/');
    assert.equal(directives(res.headers['content-security-policy'])['frame-ancestors'], 'https://salesos.se');
    assert.equal(res.headers['x-frame-options'], undefined, 'DENY would contradict the allowed ancestor');
  });
  clearEnv();
  process.env.SALESOS_GRANTS_FRAME_ANCESTORS = "'none'";
  await withServer({}, async (port) => {
    const res = await get(port, '/');
    assert.equal(directives(res.headers['content-security-policy'])['frame-ancestors'], "'none'");
    assert.equal(res.headers['x-frame-options'], 'DENY');
  });
});

test('T-052: the policy is also on the 401 and 404 paths, and the API key still rules /v1', async () => {
  clearEnv();
  process.env.SALESOS_GRANTS_API_KEY = PUBLIC_TEST_KEY;
  process.env.SALESOS_GRANTS_CORS_ORIGIN = 'https://grants.salesos.se';
  process.env.SALESOS_GRANTS_WEBHOOK_IP_POLICY = 'block-private';
  await withServer({ publicHost: 'grants.salesos.se' }, async (port) => {
    const unauthorized = await get(port, '/v1/stats');
    assert.equal(unauthorized.status, 401);
    assert.ok(unauthorized.headers['content-security-policy'], 'an error response carries the policy too');
    assert.equal(unauthorized.headers['x-frame-options'], 'DENY');

    const missing = await get(port, '/v1/not-a-route');
    assert.equal(missing.status, 401, 'the key is checked before routing (unchanged)');
    const withKey = await get(port, '/v1/not-a-route', { 'x-api-key': PUBLIC_TEST_KEY });
    assert.equal(withKey.status, 404);
    assert.ok(withKey.headers['content-security-policy']);
  });
});

test('startServer rejects an invalid resolved port with an actionable error', () => {
  clearEnv();
  for (const bad of ['abc', '', '3000.5', '65536', '-1']) {
    process.env.PORT = bad;
    assert.throws(() => startServer({}), /invalid server port/, `PORT=${JSON.stringify(bad)} must be rejected`);
  }
  delete process.env.PORT;
  for (const bad of [Number.NaN, 3.5, 65536, -1]) {
    assert.throws(() => startServer({ port: bad }), /invalid server port/, `port=${bad} must be rejected`);
  }
});

test('T-052: the header set is a pure function of config and request', async () => {
  clearEnv();
  const cfg = resolveServerConfig({ publicHost: 'grants.salesos.se' });
  const headers = securityHeaders(cfg, { headers: { host: 'internal:3111' }, socket: {} });
  assert.equal(headers['Strict-Transport-Security'], DEFAULT_HSTS);
  assert.ok(headers['Content-Security-Policy'].includes('https://grants.salesos.se'));
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(Object.keys(headers).length, 6);
});
