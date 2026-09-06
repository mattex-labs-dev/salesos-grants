/** HTTP API tests (T-002: split of smoke.test.mjs; synthetic fixture per T-008). */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as http from 'node:http';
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

const get = (path) =>
  new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    }).on('error', reject);
  });

const post = (path, payload) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path, method: 'POST', headers: { 'Content-Type': 'application/json' } },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      },
    );
    req.on('error', reject);
    req.end(JSON.stringify(payload));
  });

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
