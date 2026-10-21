/** HTTP API tests (T-002: split of smoke.test.mjs; synthetic fixture per T-008). */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { loadGrants } from '../lib/catalog.js';
import { createServer } from '../lib/api/server.js';

const grants = loadGrants();
/** Fixed instant so orchestration assertions are reproducible in any timezone. */
const FIXED_NOW = '2026-09-11T12:00:00Z';
const exampleSme = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../data/companies/example-sme.json', import.meta.url)),
    'utf8',
  ),
);

let server;
let port;

const get = (path, targetPort = port, extraHeaders = {}) =>
  new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: targetPort, path, headers: extraHeaders }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
  });

const post = (path, payload, extraHeaders = {}, targetPort = port) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: targetPort, path, method: 'POST', headers: { 'Content-Type': 'application/json', ...extraHeaders } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
      },
    );
    req.on('error', reject);
    req.end(JSON.stringify(payload));
  });

const postRaw = (path, raw, extraHeaders = {}, targetPort = port) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: targetPort, path, method: 'POST', headers: { 'Content-Type': 'application/json', ...extraHeaders } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
      },
    );
    req.on('error', reject);
    req.end(raw);
  });

const send = (method, path, payload, targetPort = port) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: targetPort, path, method, headers: { 'Content-Type': 'application/json' } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
      },
    );
    req.on('error', reject);
    req.end(payload === undefined ? undefined : JSON.stringify(payload));
  });

const put = (path, payload, targetPort = port) => send('PUT', path, payload, targetPort);
const patch = (path, payload, targetPort = port) => send('PATCH', path, payload, targetPort);
const del = (path, targetPort = port) => send('DELETE', path, undefined, targetPort);

const getWithHeaders = (path, headers, targetPort = port) =>
  new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: targetPort, path, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
  });

const preflight = (path, targetPort = port) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: targetPort, path, method: 'OPTIONS' }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });

/** Run a callback against an ephemeral server with custom options (T-010: key/CORS/limits). */
async function withEphemeralServer(options, fn) {
  const srv = createServer(options);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  try {
    await fn(srv.address().port);
  } finally {
    srv.close();
  }
}

before(async () => {
  server = createServer({});
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(() => server.close());

test('GET /health', async () => {
  const health = await get('/health');
  assert.equal(health.status, 200);
  assert.ok(JSON.parse(health.body).ok);
});

test('GET /v1/grants returns the catalog', async () => {
  const list = await get('/v1/grants?lang=en');
  assert.equal(JSON.parse(list.body).length, grants.length);
});

test('T-030: reminders and calendar expose the same exact source deadline', async () => {
  const reminders = await get('/v1/reminders?days=14&now=2026-09-04T12:00:00Z');
  assert.equal(reminders.status, 200);
  const row = JSON.parse(reminders.body).find((r) => r.grantId === 'vinnova-test-demo-smf-2026');
  assert.equal(row.closesOn, '2026-09-08');
  assert.equal(row.daysToClose, 5, 'human countdown remains rounded up');

  const calendar = await get('/v1/calendar.ics?days=14&now=2026-09-04T12:00:00Z');
  assert.equal(calendar.status, 200);
  const event = calendar.body.split('BEGIN:VEVENT').find((block) => block.includes('UID:vinnova-test-demo-smf-2026@salesos-grants'));
  assert.match(event, /DTSTART;VALUE=DATE:20260908\r?\n/);
  assert.doesNotMatch(event, /DTSTART;VALUE=DATE:20260909/);
});

test('T-034: strategy JSON and Markdown routes honor the requested now', async () => {
  const query = 'companyId=example-sme&lang=en&now=2026-09-04T23:59:59.000Z';
  const strategy = await get(`/v1/strategy?${query}`);
  assert.equal(strategy.status, 200);
  assert.match(JSON.parse(strategy.body).reportMarkdown, /Generated by SalesOS Grants · 2026-09-04/);

  const report = await get(`/v1/report?${query}`);
  assert.equal(report.status, 200);
  assert.match(report.body, /Generated by SalesOS Grants · 2026-09-04/);

});

test('POST /v1/match matches the synthetic fixture over the whole catalog', async () => {
  const res = await post('/v1/match', { company: exampleSme, lang: 'sv' });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(res.body).matches.length, grants.length);
});

test('POST /v1/draft returns a markdown draft', async () => {
  const res = await post('/v1/draft', { company: exampleSme, grantId: 'eurostars', lang: 'en' });
  assert.equal(res.status, 200);
  assert.ok(JSON.parse(res.body).markdown.includes('Eurostars'));
});

// --- T-010: API hardening ---

test('T-010: malformed JSON body -> 400 with { error } (never 500)', async () => {
  const res = await postRaw('/v1/match', '{not json');
  assert.equal(res.status, 400);
  assert.ok(JSON.parse(res.body).error);
});

test('T-010: non-object or incomplete company profile -> 400', async () => {
  for (const company of ['abc', 42, ['x'], { id: 'x' }, { id: 'x', name: 'Y' }, { name: 'Y', country: 'SE' }]) {
    const res = await post('/v1/match', { company });
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(company)}`);
    assert.ok(JSON.parse(res.body).error);
  }
  const empty = await post('/v1/match', {});
  assert.equal(empty.status, 400);
});

test('T-010: non-object JSON body -> 400 (no TypeError/500)', async () => {
  for (const raw of ['"just-a-string"', '[1,2,3]', '42']) {
    const res = await postRaw('/v1/match', raw);
    assert.equal(res.status, 400, `expected 400 for ${raw}`);
  }
});

test('T-010: unknown lang -> 400 on /v1/*; console root keeps the sv fallback', async () => {
  const list = await get('/v1/grants?lang=de');
  assert.equal(list.status, 400);
  assert.ok(JSON.parse(list.body).error);
  const match = await post('/v1/match', { company: exampleSme, lang: 'xx' });
  assert.equal(match.status, 400);
  const root = await get('/?lang=de');
  assert.equal(root.status, 200);
});

test('T-010: oversized body -> 413 (configured limit)', async () => {
  await withEphemeralServer({ maxBodyBytes: 64 }, async (p) => {
    const res = await post('/v1/match', { company: exampleSme }, {}, p);
    assert.equal(res.status, 413);
    assert.ok(JSON.parse(res.body).error);
  });
});

test('T-010: default 1 MB body limit -> 413', async () => {
  const raw = `{\"company\":${JSON.stringify(exampleSme)},\"pad\":\"${'x'.repeat(1_100_000)}\"}`;
  assert.ok(raw.length > 1_048_576);
  const res = await postRaw('/v1/match', raw);
  assert.equal(res.status, 413);
});

test('T-010: x-api-key enforced when configured; /health stays open', async () => {
  await withEphemeralServer({ apiKey: 's3cret-test-key' }, async (p) => {
    const denied = await get('/v1/grants', p);
    assert.equal(denied.status, 401);
    assert.ok(JSON.parse(denied.body).error);
    const wrong = await post('/v1/match', { company: exampleSme }, { 'x-api-key': 'wrong-key' }, p);
    assert.equal(wrong.status, 401);
    const health = await get('/health', p);
    assert.equal(health.status, 200);
    const allowed = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: p, path: '/v1/grants', headers: { 'x-api-key': 's3cret-test-key' } }, (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      }).on('error', reject);
    });
    assert.equal(allowed.status, 200);
    assert.equal(JSON.parse(allowed.body).length, grants.length);
  });
});

test('T-010: CORS origin defaults to * and is configurable', async () => {
  const plain = await get('/v1/grants');
  assert.equal(plain.headers['access-control-allow-origin'], '*');
  const pre = await preflight('/v1/match');
  assert.equal(pre.status, 204);
  assert.equal(pre.headers['access-control-allow-origin'], '*');
  await withEphemeralServer({ corsOrigin: 'https://konsol.example.se' }, async (p) => {
    const res = await get('/v1/grants', p);
    assert.equal(res.headers['access-control-allow-origin'], 'https://konsol.example.se');
  });
});

test('T-010: CLI server binds 127.0.0.1 by default', async () => {
  const cliPath = fileURLToPath(new URL('../lib/cli.js', import.meta.url));
  const child = spawn(process.execPath, [cliPath, 'server', '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  const addr = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not print address in time. Got: ${out}`)), 15000);
    child.stdout.on('data', (c) => {
      out += c.toString();
      const m = out.match(/listening on http:\/\/([^:]+):(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ host: m[1], port: Number(m[2]) });
      }
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early with code ${code}. Output: ${out}`));
    });
  });
  try {
    assert.equal(addr.host, '127.0.0.1');
    const health = await get('/health', addr.port);
    assert.equal(health.status, 200);
    assert.ok(JSON.parse(health.body).ok);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.on('exit', resolve));
  }
});

/* --- T-039: query validation, freshness surface, webhook input validation --- */

test('T-039: GET /v1/freshness reports catalog rows needing review', async () => {
  const res = await get('/v1/freshness');
  assert.equal(res.status, 200);
  const report = JSON.parse(res.body);
  assert.equal(report.grants, grants.length);
  assert.equal(report.healthy + report.rows.length, report.grants);
  assert.equal(report.staleAfterDays, 90);
  assert.ok(report.summary.sv && report.summary.en, 'summary is bilingual');
});

test('T-039: an unparseable days parameter is a 400, not a silently empty list', async () => {
  for (const path of ['/v1/reminders?days=abc', '/v1/calendar.ics?days=abc', '/v1/freshness?days=abc']) {
    const res = await get(path);
    assert.equal(res.status, 400, `${path} must reject a non-integer days`);
    assert.match(JSON.parse(res.body).error, /days/);
  }
  for (const path of ['/v1/reminders?days=0', '/v1/reminders?days=-5', '/v1/reminders?days=99999']) {
    const res = await get(path);
    assert.equal(res.status, 400, `${path} must reject an out-of-range days`);
  }
  const ok = await get('/v1/reminders?days=14');
  assert.equal(ok.status, 200, 'a valid window is still accepted');
});

test('T-039: webhook creation rejects non-HTTP urls and out-of-range thresholds', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-grants-runtime-'));
  const previous = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  process.env.SALESOS_GRANTS_RUNTIME_DIR = dir;
  try {
    await withEphemeralServer({}, async (targetPort) => {
      const badScheme = await post('/v1/webhooks', { url: 'file:///etc/passwd' }, {}, targetPort);
      assert.equal(badScheme.status, 400);
      assert.match(JSON.parse(badScheme.body).error, /http/);

      const badThreshold = await post(
        '/v1/webhooks',
        { url: 'https://example.test/hook', thresholdDays: 0 },
        {},
        targetPort,
      );
      assert.equal(badThreshold.status, 400);

      const ok = await post(
        '/v1/webhooks',
        { url: 'https://example.test/hook', thresholdDays: 14 },
        {},
        targetPort,
      );
      assert.equal(ok.status, 201);
      assert.equal(JSON.parse(ok.body).url, 'https://example.test/hook');
    });
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
    else process.env.SALESOS_GRANTS_RUNTIME_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* --- T-040: profile-shape validation, CRM surface coverage, error logging --- */

async function withTempRuntime(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-grants-runtime-'));
  const previous = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  process.env.SALESOS_GRANTS_RUNTIME_DIR = dir;
  try {
    return await fn(dir);
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
    else process.env.SALESOS_GRANTS_RUNTIME_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('T-040: PUT /v1/companies rejects mistyped key figures instead of storing them', async () => {
  await withTempRuntime(async () => {
    await withEphemeralServer({}, async (targetPort) => {
      const missingCountry = await put('/v1/companies/t040-new', { name: 'T040 new' }, targetPort);
      assert.equal(missingCountry.status, 400, 'country is mandatory for a newly created profile');
      assert.match(JSON.parse(missingCountry.body).error, /country is required when creating/);
      assert.equal((await get('/v1/companies/t040-new', targetPort)).status, 404, 'failed creation leaves no partial row');

      const bad = await put('/v1/companies/t040-co', { name: 'T040', country: 'SE', employees: '8' }, targetPort);
      assert.equal(bad.status, 400, JSON.stringify(bad.body));
      assert.match(JSON.parse(bad.body).error, /employees must be a finite number/);

      const badArray = await put('/v1/companies/t040-co', { name: 'T040', country: 'SE', partnersCountries: 'DK' }, targetPort);
      assert.equal(badArray.status, 400);

      const badCountry = await put('/v1/companies/t040-co', { name: 'T040', country: 46 }, targetPort);
      assert.equal(badCountry.status, 400);

      const ok = await put('/v1/companies/t040-co', { name: 'T040', country: 'SE', employees: 8, revenue: 4000000 }, targetPort);
      assert.equal(ok.status, 200);
      const stored = await get('/v1/companies/t040-co', targetPort);
      assert.equal(JSON.parse(stored.body).employees, 8, 'valid figures persist');

      const partial = await put('/v1/companies/t040-co', { region: 'Västra Götaland' }, targetPort);
      assert.equal(partial.status, 200, 'partial update of an existing profile does not need country');
      assert.equal(JSON.parse(partial.body).country, 'SE', 'the existing country is preserved');
      assert.equal(JSON.parse(partial.body).employees, 8, 'omitted fields are preserved');
    });
  });
});

test('T-040: a realistic profile still round-trips through PUT', async () => {
  await withTempRuntime(async () => {
    await withEphemeralServer({}, async (targetPort) => {
      const res = await put('/v1/companies/example-sme', exampleSme, targetPort);
      assert.equal(res.status, 200);
      const reloaded = JSON.parse((await get('/v1/companies/example-sme', targetPort)).body);
      assert.equal(reloaded.employees, exampleSme.employees);
      assert.equal(reloaded.country, 'SE');
    });
  });
});

test('T-040: the application pipeline upserts instead of duplicating, and deletes', async () => {
  await withTempRuntime(async () => {
    await withEphemeralServer({}, async (targetPort) => {
      await put('/v1/companies/t040-co', { name: 'T040', country: 'SE' }, targetPort);

      const created = await post('/v1/applications', { companyId: 't040-co', grantId: 'vgr-digitaliseringscheck' }, {}, targetPort);
      assert.equal(created.status, 201);
      const initial = JSON.parse(created.body);
      assert.equal(initial.status, 'identified', 'new pipeline rows keep the default status');
      const id = initial.id;

      const again = await post('/v1/applications', { companyId: 't040-co', grantId: 'vgr-digitaliseringscheck' }, {}, targetPort);
      assert.equal(again.status, 200, 'same company x grant is an update, not a new row');
      assert.equal(JSON.parse(again.body).id, id);
      assert.equal(JSON.parse(again.body).status, 'identified', 'an omitted status preserves the current value');

      const explicitStatus = await post('/v1/applications', {
        companyId: 't040-co',
        grantId: 'vgr-digitaliseringscheck',
        status: 'reviewing',
      }, {}, targetPort);
      assert.equal(explicitStatus.status, 200);
      assert.equal(JSON.parse(explicitStatus.body).status, 'reviewing', 'an explicit status still updates the row');

      const list = JSON.parse((await get('/v1/applications?companyId=t040-co', targetPort)).body);
      assert.equal(list.length, 1, 'no duplicate pipeline row');

      const patched = await patch(`/v1/applications/${id}`, { status: 'submitted' }, targetPort);
      assert.equal(patched.status, 200);
      assert.equal(JSON.parse(patched.body).status, 'submitted');
      assert.ok(JSON.parse(patched.body).submittedAt, 'submitting stamps submittedAt');

      const langPatch = await patch(`/v1/applications/${id}`, { lang: 'en' }, targetPort);
      assert.equal(langPatch.status, 200);
      assert.equal(JSON.parse(langPatch.body).lang, 'en', 'PATCH persists the validated lang field');

      const idempotent = await post('/v1/applications', { companyId: 't040-co', grantId: 'vgr-digitaliseringscheck' }, {}, targetPort);
      assert.equal(idempotent.status, 200);
      assert.equal(JSON.parse(idempotent.body).status, 'submitted', 'omitting status preserves the progressed pipeline stage');
      assert.equal(JSON.parse(idempotent.body).lang, 'en', 'omitting lang preserves the existing language');

      const unknownGrant = await post('/v1/applications', { companyId: 't040-co', grantId: 'nope' }, {}, targetPort);
      assert.equal(unknownGrant.status, 404);
      const unknownCompany = await post('/v1/applications', { companyId: 'nope', grantId: 'vgr-digitaliseringscheck' }, {}, targetPort);
      assert.equal(unknownCompany.status, 404);

      const removed = await del(`/v1/applications/${id}`, targetPort);
      assert.equal(removed.status, 200);
      assert.equal(JSON.parse((await get('/v1/applications?companyId=t040-co', targetPort)).body).length, 0);
    });
  });
});

test('AUTH-002: API outcome weights stay scoped to the requested company', async () => {
  await withTempRuntime(async () => {
    await withEphemeralServer({}, async (targetPort) => {
      for (const id of ['auth-company-a', 'auth-company-b']) {
        const profile = await put(`/v1/companies/${id}`, { name: id, country: 'SE' }, targetPort);
        assert.equal(profile.status, 200);
      }

      const other = await post('/v1/applications', {
        companyId: 'auth-company-b',
        grantId: 'eurostars',
        status: 'awarded',
      }, {}, targetPort);
      assert.equal(other.status, 201);

      const isolated = await get('/v1/orchestrate?companyId=auth-company-a', targetPort);
      assert.equal(isolated.status, 200);
      assert.deepEqual(JSON.parse(isolated.body).weights, { grantBoost: {}, tagBoost: {} });

      const own = await post('/v1/applications', {
        companyId: 'auth-company-a',
        grantId: 'eurostars',
        status: 'awarded',
      }, {}, targetPort);
      assert.equal(own.status, 201);
      const calibrated = await get('/v1/orchestrate?companyId=auth-company-a', targetPort);
      assert.equal(JSON.parse(calibrated.body).weights.grantBoost.eurostars, 8);
    });
  });
});

test('T-040: server-side failures are written to the log, client errors are not', async () => {
  await withTempRuntime(async (dir) => {
    fs.writeFileSync(path.join(dir, 'state.json'), '{ not json', 'utf8');
    const lines = [];
    const originalWrite = process.stderr.write.bind(process.stderr);
    process.stderr.write = (chunk) => { lines.push(String(chunk)); return true; };
    try {
      await withEphemeralServer({}, async (targetPort) => {
        const failing = await get('/v1/companies', targetPort);
        assert.equal(failing.status, 500, 'corrupt runtime state is an explicit 500');
        const notFound = await get('/v1/grants/does-not-exist', targetPort);
        assert.equal(notFound.status, 404);
      });
    } finally {
      process.stderr.write = originalWrite;
    }
    const errors = lines.map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(errors.length, 1, 'exactly one 5xx line: 4xx must stay silent');
    assert.equal(errors[0].level, 'error');
    assert.equal(errors[0].status, 500);
    assert.equal(errors[0].service, 'salesos-grants');
    assert.equal(errors[0].path, '/v1/companies');
    assert.ok(errors[0].message, 'the failure reason is recorded');
  });
});

test('T-040: static console assets are served and path traversal is refused', async () => {
  const index = await get('/');
  assert.equal(index.status, 200);
  assert.match(index.headers['content-type'], /text\/html/);
  const script = await get('/app.js');
  assert.equal(script.status, 200);
  assert.match(script.headers['content-type'], /javascript/);
  for (const evil of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/%2e%2e/etc/passwd']) {
    const res = await get(evil);
    assert.equal(res.status, 404, `${evil} must not escape web/`);
  }
});

/* --- T-041: correlation id + outbound webhook host allowlist --- */

test('T-041: every response carries a correlation id and a caller id is reused', async () => {
  const health = await get('/health');
  assert.match(health.headers['x-request-id'], /^[A-Za-z0-9._-]{1,64}$/, 'a generated id is a simple token');

  await withEphemeralServer({}, async (targetPort) => {
    const echoed = await getWithHeaders('/health', { 'x-request-id': 'customer-abc-123' }, targetPort);
    assert.equal(echoed.headers['x-request-id'], 'customer-abc-123');

    // A malformed id must never be echoed back: only simple tokens are reused,
    // so a caller cannot smuggle control characters into logs or responses.
    // (Node itself refuses raw CRLF in header values, so use a spacey value.)
    const hostile = await getWithHeaders('/health', { 'x-request-id': 'bad id with spaces' }, targetPort);
    assert.equal(hostile.status, 200);
    assert.notEqual(hostile.headers['x-request-id'], 'bad id with spaces');
    assert.match(hostile.headers['x-request-id'], /^[A-Za-z0-9._-]{1,64}$/);
  });
});

test('T-041: request logs use route templates and omit identifiers', async () => {
  const previous = process.env.SALESOS_GRANTS_REQUEST_LOG;
  process.env.SALESOS_GRANTS_REQUEST_LOG = '1';
  const lines = [];
  const originalWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = (chunk, ...args) => {
    const text = Buffer.isBuffer(chunk) ? chunk.toString() : String(chunk);
    if (text.startsWith('{"level":')) {
      lines.push(text);
      return true;
    }
    return originalWrite(chunk, ...args);
  };
  try {
    await withEphemeralServer({}, async (targetPort) => {
      const response = await getWithHeaders('/v1/applications/customer-private-991', {}, targetPort);
      assert.equal(response.status, 404);
    });
  } finally {
    process.stdout.write = originalWrite;
    if (previous === undefined) delete process.env.SALESOS_GRANTS_REQUEST_LOG;
    else process.env.SALESOS_GRANTS_REQUEST_LOG = previous;
  }
  const logged = lines.map((line) => JSON.parse(line.trim()));
  assert.equal(logged.length, 1);
  assert.equal(logged[0].path, '/v1/applications/*');
  assert.equal(JSON.stringify(logged).includes('customer-private-991'), false);
});

test('T-041: the error log line carries the correlation id', async () => {
  await withTempRuntime(async (dir) => {
    fs.writeFileSync(path.join(dir, 'state.json'), '{ not json', 'utf8');
    const lines = [];
    const originalWrite = process.stderr.write.bind(process.stderr);
    process.stderr.write = (chunk) => { lines.push(String(chunk)); return true; };
    let correlationId;
    try {
      await withEphemeralServer({}, async (targetPort) => {
        const failing = await getWithHeaders('/v1/companies', { 'x-request-id': 'trace-42' }, targetPort);
        assert.equal(failing.status, 500);
        correlationId = failing.headers['x-request-id'];
      });
    } finally {
      process.stderr.write = originalWrite;
    }
    assert.equal(correlationId, 'trace-42');
    const logged = lines.map((l) => JSON.parse(l.trim())).filter((l) => l.level === 'error');
    assert.equal(logged.length, 1);
    assert.match(logged[0].message, /^trace-42 /, 'the log line and the customer response share one id');
  });
});

test('T-041: SALESOS_GRANTS_WEBHOOK_HOSTS restricts outbound targets when configured', async () => {
  await withTempRuntime(async () => {
    const previous = process.env.SALESOS_GRANTS_WEBHOOK_HOSTS;
    try {
      process.env.SALESOS_GRANTS_WEBHOOK_HOSTS = 'hooks.example.test, internal.example.test';
      await withEphemeralServer({}, async (targetPort) => {
        const blocked = await post('/v1/webhooks', { url: 'https://evil.test/hook' }, {}, targetPort);
        assert.equal(blocked.status, 400);
        assert.match(JSON.parse(blocked.body).error, /not allowed/);

        const allowed = await post('/v1/webhooks', { url: 'https://hooks.example.test/hook' }, {}, targetPort);
        assert.equal(allowed.status, 201);
      });
    } finally {
      if (previous === undefined) delete process.env.SALESOS_GRANTS_WEBHOOK_HOSTS;
      else process.env.SALESOS_GRANTS_WEBHOOK_HOSTS = previous;
    }

    // Unset keeps today's behaviour: scheme checked, any host accepted.
    await withEphemeralServer({}, async (targetPort) => {
      const open = await post('/v1/webhooks', { url: 'https://elsewhere.test/hook' }, {}, targetPort);
      assert.equal(open.status, 201, 'no allowlist means no new restriction');
      const badScheme = await post('/v1/webhooks', { url: 'file:///etc/passwd' }, {}, targetPort);
      assert.equal(badScheme.status, 400, 'scheme validation always applies');
    });
  });
});

/* --- T-043: coverage for the read surfaces that had none --- */

test('T-043: GET /v1/orchestrate returns every agent view in one call', async () => {
  const orchRes = await get(`/v1/orchestrate?companyId=example-sme&now=${FIXED_NOW}`);
  assert.equal(orchRes.status, 200, 'orchestrate answers with a company view');
  const orch = JSON.parse(orchRes.body);
  assert.equal(orch.company.id, 'example-sme');
  assert.equal(orch.match.companyId, 'example-sme');
  assert.equal(orch.generatedAt, new Date(FIXED_NOW).toISOString());
  assert.equal(orch.agents.length, 7);
  assert.equal(orch.match.matches.length, grants.length);
  assert.ok(orch.completeness.score >= 0 && orch.completeness.score <= 100);
  assert.ok(Array.isArray(orch.reminders));
  assert.ok(orch.briefing.spokenText.length > 0, 'briefing is speakable');
  assert.equal(orch.strategy.phases.length, 3);
  assert.match(orch.strategy.reportMarkdown, /minimis/i);
  assert.equal(orch.aid.capSEK, 2_000_000);
  assert.ok(orch.next.length > 0 && orch.next.length <= 4);
  assert.ok(orch.weights, 'learned weights are exposed for inspection');
});

test('T-043: GET /v1/briefing is bilingual and mentions the deadline pressure', async () => {
  const sv = JSON.parse((await get('/v1/briefing?companyId=example-sme&lang=sv')).body);
  assert.ok(sv.headline.sv && sv.headline.en, 'headline carries both languages');
  assert.match(sv.spokenText, /behöriga|komplett/i);
  const en = JSON.parse((await get('/v1/briefing?companyId=example-sme&lang=en')).body);
  assert.match(en.spokenText, /eligible|complete/i);
});

test('T-043: GET /v1/aid reports de minimis headroom for the company', async () => {
  const aid = JSON.parse((await get('/v1/aid?companyId=example-sme')).body);
  assert.equal(aid.companyId, 'example-sme');
  assert.equal(aid.capSEK, 2_000_000);
  assert.equal(aid.capEUR, 300_000);
  assert.ok(Number.isFinite(aid.remainingSEK));
  assert.ok(aid.note.sv && aid.note.en);
});

test('T-043: GET /v1/compare returns only the requested grants', async () => {
  const ids = 'vgr-digitaliseringscheck,horizon-europe';
  const cmp = JSON.parse((await get(`/v1/compare?companyId=example-sme&ids=${ids}`)).body);
  assert.deepEqual(cmp.matches.map((m) => m.grantId).sort(), ['horizon-europe', 'vgr-digitaliseringscheck']);
  const single = JSON.parse((await get('/v1/compare?companyId=example-sme&ids=vgr-digitaliseringscheck')).body);
  assert.equal(single.matches.length, 1);
  assert.ok(single.matches[0].recommendation.sv, 'each match carries its own recommendation');
});

test('T-043: dispatch preview is a dry run that never posts anything', async () => {
  await withTempRuntime(async () => {
    await withEphemeralServer({}, async (targetPort) => {
      await post('/v1/webhooks', { url: 'https://hooks.example.test/deadlines', thresholdDays: 45 }, {}, targetPort);
      const preview = JSON.parse((await get('/v1/reminders/dispatch?days=45', targetPort)).body);
      assert.equal(preview.dryRun, true);
      assert.equal(preview.payloads.length, 1);
      assert.equal(preview.payloads[0].url, 'https://hooks.example.test/deadlines');
      assert.ok(Array.isArray(preview.payloads[0].reminders));

      const explicitDryRun = JSON.parse(
        (await post('/v1/reminders/dispatch', { dryRun: true }, {}, targetPort)).body,
      );
      assert.equal(explicitDryRun.dryRun, true, 'POST stays dry unless dryRun:false is sent');
    });
  });
});

test('T-043: /health reports the runtime-state dependency', async () => {
  await withTempRuntime(async (dir) => {
    await withEphemeralServer({}, async (targetPort) => {
      const healthy = JSON.parse((await get('/health', targetPort)).body);
      assert.equal(healthy.ok, true);
      assert.equal(healthy.runtimeState, 'ok');
      assert.equal(healthy.grants, grants.length);

      fs.writeFileSync(path.join(dir, 'state.json'), '{ not json', 'utf8');
      const broken = await get('/health', targetPort);
      assert.equal(broken.status, 503, 'a corrupt runtime state must fail a health probe');
      const body = JSON.parse(broken.body);
      assert.equal(body.ok, false);
      assert.equal(body.runtimeState, 'error');
      assert.ok(body.grants > 0, 'the catalog itself is still reported');
    });
  });
});

/* --- T-044: dispatch idempotency end to end through the API --- */

test('T-044: a second dispatch does not resend the same deadlines', async () => {
  const received = [];
  const target = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      received.push(JSON.parse(body));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise((resolve) => target.listen(0, '127.0.0.1', resolve));
  const targetUrl = `http://127.0.0.1:${target.address().port}/hook`;

  try {
    await withTempRuntime(async () => {
      await withEphemeralServer({ capabilities: { liveDispatch: true } }, async (targetPort) => {
        const subscription = await post('/v1/webhooks', { url: targetUrl, thresholdDays: 365 }, {}, targetPort);
        assert.equal(subscription.status, 201, 'the test needs a real subscription');

        const first = JSON.parse((await post('/v1/reminders/dispatch', { dryRun: false }, {}, targetPort)).body);
        assert.equal(first.dryRun, false);
        assert.equal(first.sent.length, 1);
        assert.equal(first.sent[0].ok, true);
        assert.ok(first.sent[0].delivered.length > 0, 'the first run delivers the due deadlines');
        assert.deepEqual(first.sent[0].skipped, []);
        assert.equal(received.length, 1);

        const second = JSON.parse((await post('/v1/reminders/dispatch', { dryRun: false }, {}, targetPort)).body);
        assert.equal(second.sent[0].status, 204, 'nothing new to send');
        assert.deepEqual(second.sent[0].delivered, []);
        assert.equal(second.sent[0].skipped.length, first.sent[0].delivered.length);
        assert.equal(received.length, 1, 'the webhook target is not called a second time');

        const preview = JSON.parse((await get('/v1/reminders/dispatch', targetPort)).body);
        assert.equal(
          preview.payloads[0].alreadyDelivered.length,
          first.sent[0].delivered.length,
          'the preview reports what a real send would skip',
        );

        const forced = JSON.parse(
          (await post('/v1/reminders/dispatch', { dryRun: false, force: true }, {}, targetPort)).body,
        );
        assert.equal(forced.force, true);
        assert.equal(forced.sent[0].delivered.length, first.sent[0].delivered.length);
        assert.equal(received.length, 2, 'force is an explicit operator re-send');
      });
    });
  } finally {
    target.close();
  }
});

/* --- T-045: the catalog reloads when the files change --- */

/**
 * The reload check is throttled (1 ms in these tests), so give the running
 * server a moment to observe a filesystem change before asserting on it.
 */
function settle(ms = 10) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withDataDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-grants-data-'));
  const previousData = process.env.SALESOS_GRANTS_DATA_DIR;
  const previousRefresh = process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS;
  process.env.SALESOS_GRANTS_DATA_DIR = dir;
  process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS = '1';
  fs.mkdirSync(path.join(dir, 'grants'));
  // One valid row to start from, so the server has something to serve.
  const seed = { id: 'seed-grant', provider: 'Test', name: { sv: 'Frö', en: 'Seed' }, summary: { sv: 's', en: 's' }, type: 'national', geography: ['SE'], bestFor: { sv: 'b', en: 'b' }, watchFor: { sv: 'w', en: 'w' }, fitTags: ['test'], phase: 1, url: 'https://example.test/seed', sources: ['https://example.test/seed'], checkedOn: '2026-09-01', eligibility: [] };
  fs.writeFileSync(path.join(dir, 'grants', 'seed.json'), JSON.stringify([seed]), 'utf8');
  return Promise.resolve(fn(dir)).finally(() => {
    if (previousData === undefined) delete process.env.SALESOS_GRANTS_DATA_DIR;
    else process.env.SALESOS_GRANTS_DATA_DIR = previousData;
    if (previousRefresh === undefined) delete process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS;
    else process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS = previousRefresh;
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

function grantRow(id) {
  return { id, provider: 'Test', name: { sv: id, en: id }, summary: { sv: 's', en: 's' }, type: 'national', geography: ['SE'], bestFor: { sv: 'b', en: 'b' }, watchFor: { sv: 'w', en: 'w' }, fitTags: ['test'], phase: 1, url: `https://example.test/${id}`, sources: [`https://example.test/${id}`], checkedOn: '2026-09-01', eligibility: [] };
}

test('T-045: an edited catalog is picked up without a restart', async () => {
  await withDataDir(async (dir) => {
    await withTempRuntime(async () => {
      await withEphemeralServer({}, async (targetPort) => {
        const before = JSON.parse((await get('/v1/grants', targetPort)).body);
        assert.deepEqual(before.map((g) => g.id), ['seed-grant']);

        fs.writeFileSync(path.join(dir, 'grants', 'extra.json'), JSON.stringify([grantRow('added-grant')]), 'utf8');
        await settle();

        const after = JSON.parse((await get('/v1/grants', targetPort)).body);
        assert.deepEqual(
          after.map((g) => g.id).sort(),
          ['added-grant', 'seed-grant'],
          'the new file is served by the running server, no restart',
        );

        fs.rmSync(path.join(dir, 'grants', 'extra.json'));
        await settle();
        const removed = JSON.parse((await get('/v1/grants', targetPort)).body);
        assert.deepEqual(removed.map((g) => g.id), ['seed-grant']);
      });
    });
  });
});

test('T-045: a catalog edit that fails validation does not take the service down', async () => {
  await withDataDir(async (dir) => {
    await withTempRuntime(async () => {
      await withEphemeralServer({}, async (targetPort) => {
        assert.equal(JSON.parse((await get('/v1/grants', targetPort)).body).length, 1);

        // Duplicates an existing id: loadGrants() throws on it.
        fs.writeFileSync(path.join(dir, 'grants', 'broken.json'), JSON.stringify([grantRow('seed-grant')]), 'utf8');
        await settle();

        const served = await get('/v1/grants', targetPort);
        assert.equal(served.status, 200, 'the last good catalog keeps serving');
        assert.deepEqual(JSON.parse(served.body).map((g) => g.id), ['seed-grant']);

        const health = await get('/health', targetPort);
        assert.equal(health.status, 503, 'the failure is visible to a health probe');
        assert.equal(JSON.parse(health.body).catalogState, 'error');

        fs.rmSync(path.join(dir, 'grants', 'broken.json'));
        await settle();
        const recovered = await get('/health', targetPort);
        assert.equal(recovered.status, 200, 'and it clears once the file is fixed or gone');
        assert.equal(JSON.parse(recovered.body).catalogState, 'ok');
      });
    });
  });
});

test('T-045: SALESOS_GRANTS_CATALOG_REFRESH_MS=0 pins the catalog to boot time', async () => {
  await withDataDir(async (dir) => {
    await withTempRuntime(async () => {
      process.env.SALESOS_GRANTS_CATALOG_REFRESH_MS = '0';
      await withEphemeralServer({}, async (targetPort) => {
        const before = JSON.parse((await get('/v1/grants', targetPort)).body).length;
        fs.writeFileSync(path.join(dir, 'grants', 'extra.json'), JSON.stringify([grantRow('added-grant')]), 'utf8');
        await settle();
        const after = JSON.parse((await get('/v1/grants', targetPort)).body);
        assert.equal(after.length, before, 'a host that pins the catalog keeps the boot-time view');
      });
    });
  });
});

/* --- T-046: request metrics --- */

test('C-1: GET /v1/openapi.json serves the same document committed at docs/openapi.json', async () => {
  const res = await get('/v1/openapi.json');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/json/);
  const served = JSON.parse(res.body);
  assert.equal(served.openapi, '3.1.0');
  assert.ok(served.paths['/v1/openapi.json'], 'the served spec describes its own endpoint');
  // The endpoint and the committed file are the same projection of the route
  // table, so they must be byte-for-byte identical.
  const committed = JSON.parse(
    fs.readFileSync(fileURLToPath(new URL('../docs/openapi.json', import.meta.url)), 'utf8'),
  );
  assert.deepEqual(served, committed);
});

test('C-1: /v1/openapi.json follows the same API-key rule as the rest of /v1', async () => {
  const previous = process.env.SALESOS_GRANTS_API_KEY;
  process.env.SALESOS_GRANTS_API_KEY = 'openapi-secret';
  try {
    await withEphemeralServer({}, async (targetPort) => {
      const denied = await get('/v1/openapi.json', targetPort);
      assert.equal(denied.status, 401);

      const allowed = await get('/v1/openapi.json', targetPort, { 'x-api-key': 'openapi-secret' });
      assert.equal(allowed.status, 200);
      assert.equal(JSON.parse(allowed.body).openapi, '3.1.0');
    });
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_API_KEY;
    else process.env.SALESOS_GRANTS_API_KEY = previous;
  }
});

test('T-046: /v1/metrics reports per-route latency without leaking identifiers', async () => {
  await withEphemeralServer({}, async (targetPort) => {
    await get('/v1/grants', targetPort);
    await get('/v1/grants', targetPort);
    await get(`/v1/orchestrate?companyId=example-sme`, targetPort);
    await get('/v1/applications/app-does-not-exist', targetPort); // 404, still measured
    await get('/health', targetPort);

    const snapshot = JSON.parse((await get('/v1/metrics', targetPort)).body);
    assert.equal(snapshot.service, 'salesos-grants');
    assert.ok(snapshot.uptimeSeconds >= 0);
    assert.ok(snapshot.requests >= 5, 'every finished request is counted');

    const byRoute = new Map(snapshot.routes.map((r) => [r.route, r]));
    assert.equal(byRoute.get('/v1/grants').count, 2);
    assert.equal(byRoute.get('/v1/orchestrate').count, 1);
    assert.ok(byRoute.get('/v1/applications/*'), 'the id is collapsed, not used as a label');
    for (const route of snapshot.routes) {
      assert.equal(route.p95Ms >= route.p50Ms, true, `${route.route}: p95 >= p50`);
      assert.ok(Number.isFinite(route.avgMs) && route.avgMs >= 0, `${route.route}: finite average`);
      assert.equal(route.count >= route.errorCount, true);
    }

    // Nothing in the payload may carry a customer or application identifier.
    const serialized = JSON.stringify(snapshot);
    assert.equal(serialized.includes('example-sme'), false, 'no companyId in metrics');
    assert.equal(serialized.includes('app-does-not-exist'), false, 'no application id in metrics');
  });
});

test('T-046: /v1/metrics follows the same API-key rule as the rest of /v1', async () => {
  const previous = process.env.SALESOS_GRANTS_API_KEY;
  process.env.SALESOS_GRANTS_API_KEY = 'metrics-secret';
  try {
    await withEphemeralServer({}, async (targetPort) => {
      const denied = await get('/v1/metrics', targetPort);
      assert.equal(denied.status, 401);

      const allowed = await get('/v1/metrics', targetPort, { 'x-api-key': 'metrics-secret' });
      assert.equal(allowed.status, 200);
      assert.equal(JSON.parse(allowed.body).service, 'salesos-grants');
    });
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_API_KEY;
    else process.env.SALESOS_GRANTS_API_KEY = previous;
  }
});
