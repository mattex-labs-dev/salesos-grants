/** HTTP API tests (T-002: split of smoke.test.mjs; synthetic fixture per T-008). */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as http from 'node:http';
import { spawn } from 'node:child_process';
import { loadGrants } from '../lib/catalog.js';
import { createServer } from '../lib/api/server.js';

const grants = loadGrants();
const exampleSme = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../data/companies/example-sme.json', import.meta.url)),
    'utf8',
  ),
);

let server;
let port;

const get = (path, targetPort = port) =>
  new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: targetPort, path }, (res) => {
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
