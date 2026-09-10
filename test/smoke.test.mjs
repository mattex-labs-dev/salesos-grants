/**
 * Smoke tests for @salesos/grants (zero dependencies, run with `npm test`).
 */
import assert from 'node:assert/strict';
import { loadGrants, getGrant } from '../lib/catalog.js';
import { matchGrants, matchGrant } from '../lib/engine/match.js';
import { computeUrgency } from '../lib/engine/deadlines.js';
import { generateDraft } from '../lib/application/draft.js';
import { createServer } from '../lib/api/server.js';
import * as http from 'node:http';

const NOW = new Date('2026-09-04T12:00:00Z');
const grants = loadGrants();

// --- catalog ---
assert.ok(grants.length >= 13, `expected >= 13 grants, got ${grants.length}`);
const ids = grants.map((g) => g.id);
assert.equal(new Set(ids).size, ids.length, 'grant ids must be unique');
assert.ok(getGrant(grants, 'vinnova-innovativa-startups-2026'), 'expected startup grant in catalog');

// --- matching: example company (unknown key figures) ---
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
const formkok = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../data/companies/formkok.example.json', import.meta.url)),
    'utf8',
  ),
);
const result = matchGrants(formkok, grants, 'sv', NOW);
assert.ok(result.matches.length === grants.length);
const byId = Object.fromEntries(result.matches.map((m) => [m.grantId, m]));

// innovativa startups: employees unknown -> needs-review (hard rule unknown)
assert.equal(byId['vinnova-innovativa-startups-2026'].status, 'needs-review');

// fou-avdrag: only soft rules; unknown soft rule does not block, but adds a follow-up question
assert.equal(byId['fou-avdrag'].status, 'eligible');
assert.ok(result.followUpQuestions.some((q) => q.sv.includes('FoU')), 'FoU follow-up expected');

// almi/edih: no rules -> eligible
assert.equal(byId['almi-finansiering'].status, 'eligible');
assert.equal(byId['edih-sverige'].status, 'eligible');

// eurostars: partnersCountries known -> eligible (hard rule pass)
assert.equal(byId['eurostars'].status, 'eligible');

// eic: trl unknown -> needs-review
assert.equal(byId['eic-accelerator'].status, 'needs-review');

// interreg: partnersCountries exists -> pass hard rule -> eligible
assert.equal(byId['interreg-oks'].status, 'eligible');

// status sorting: eligible first, ineligible last
const statusOrder = { eligible: 0, conditional: 1, 'needs-review': 2, ineligible: 3 };
const ranks = result.matches.map((m) => statusOrder[m.status]);
assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), 'matches must be sorted by status rank');

// follow-up questions collected from unknown rules
assert.ok(result.followUpQuestions.length >= 2, 'expected follow-up questions');

// --- matching: big company -> hard fails ---
const bigCo = { ...formkok, id: 'big', name: 'BigCo', employees: 500, revenue: 500000000, trlEstimate: 7 };
const bigResult = matchGrants(bigCo, grants, 'en', NOW);
const bigById = Object.fromEntries(bigResult.matches.map((m) => [m.grantId, m]));
assert.equal(bigById['vinnova-innovativa-startups-2026'].status, 'ineligible');
assert.equal(bigById['affarsutvecklingscheckar'].status, 'ineligible');
// eic: trl 7 passes the hard rule, but 500 employees fails the soft SME rule -> conditional
assert.equal(bigById['eic-accelerator'].status, 'conditional');
// english output
assert.ok(bigById['eic-accelerator'].recommendation.en.includes('Apply'), 'recommendation should be in English');

// --- urgency ---
const startups = getGrant(grants, 'vinnova-innovativa-startups-2026');
const urg = computeUrgency(startups, 'sv', NOW);
assert.equal(urg.windowOpen, true);
assert.ok(urg.daysToClose && urg.daysToClose > 100, `expected >100 days, got ${urg.daysToClose}`);

// interreg round 2026:2 open at test date (closes 2026-09-11, now 2026-09-04)
const oks = getGrant(grants, 'interreg-oks');
const urg2 = computeUrgency(oks, 'sv', NOW);
assert.equal(urg2.windowOpen, true);
assert.equal(urg2.daysToClose, 8); // ceil(7d 12h) = 8

// --- draft generation ---
const md = generateDraft(formkok, getGrant(grants, 'vinnova-innovativa-startups-2026'), 'sv');
assert.ok(md.includes('Formkök Sverige AB'), 'draft must contain company name');
assert.ok(md.includes('Rawa FM'), 'draft must contain partners');
assert.ok(md.includes('4 000'), 'draft must contain proof points');
assert.ok(md.startsWith('# Utkast till bidragsansökan'), 'draft title in Swedish');
const mdEn = generateDraft(formkok, getGrant(grants, 'eurostars'), 'en');
assert.ok(mdEn.startsWith('# Grant application draft'), 'draft title in English');

// --- API server (ephemeral port) ---
const server = createServer({});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const get = (path) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path }, (res) => {
    let data = '';
    res.on('data', (c) => (data += c));
    res.on('end', () => resolve({ status: res.statusCode, body: data }));
  }).on('error', reject);
});
const health = await get('/health');
assert.equal(health.status, 200);
assert.ok(JSON.parse(health.body).ok);
const list = await get('/v1/grants?lang=en');
assert.equal(JSON.parse(list.body).length, grants.length);
assert.ok(JSON.parse(list.body).every((grant) => grant.checkedOn), 'catalog list must expose checkedOn');
assert.ok(JSON.parse(list.body).every((grant) => Array.isArray(grant.sources) && grant.sources.length > 0), 'catalog list must expose sources');
const post = (path, payload) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path, method: 'POST', headers: { 'Content-Type': 'application/json' } }, (res) => {
    let data = '';
    res.on('data', (c) => (data += c));
    res.on('end', () => resolve({ status: res.statusCode, body: data }));
  });
  req.on('error', reject);
  req.end(JSON.stringify(payload));
});
const matchRes = await post('/v1/match', { company: formkok, lang: 'sv' });
assert.equal(matchRes.status, 200);
assert.equal(JSON.parse(matchRes.body).matches.length, grants.length);
const draftRes = await post('/v1/draft', { company: formkok, grantId: 'eurostars', lang: 'en' });
assert.equal(draftRes.status, 200);
assert.ok(JSON.parse(draftRes.body).markdown.includes('Eurostars'));
server.close();

console.log(`✔ All smoke tests passed (${grants.length} grants, match, urgency, draft, API).`);
