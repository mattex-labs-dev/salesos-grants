/**
 * Smoke tests for @salesos/grants (zero dependencies, run with `npm test`).
 */
import assert from 'node:assert/strict';
import { loadGrants, getGrant } from '../lib/catalog.js';
import { matchGrants, matchGrant } from '../lib/engine/match.js';
import { computeUrgency } from '../lib/engine/deadlines.js';
import { generateDraft } from '../lib/application/draft.js';
import { createServer } from '../lib/api/server.js';
import { profileCompleteness } from '../lib/engine/completeness.js';
import { orchestrate } from '../lib/agents.js';
import { listDeadlines } from '../lib/engine/reminders.js';
import { generateBriefing } from '../lib/engine/briefing.js';
import { aidHeadroom, SE_DE_MINIMIS_SEK } from '../lib/engine/aid.js';
import { learnWeights } from '../lib/engine/outcomes.js';
import { buildStrategy } from '../lib/engine/strategy.js';
import { toIcs } from '../lib/engine/ics.js';
import { defaultChecklist } from '../lib/engine/checklist.js';
import { previewDispatch } from '../lib/engine/dispatch.js';
import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { fileURLToPath } from 'node:url';

const NOW = new Date('2026-09-04T12:00:00Z');
const grants = loadGrants();

function readCompany(file) {
  return JSON.parse(fs.readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8'));
}

// --- catalog ---
assert.ok(grants.length >= 13, `expected >= 13 grants, got ${grants.length}`);
const ids = grants.map((g) => g.id);
assert.equal(new Set(ids).size, ids.length, 'grant ids must be unique');
assert.ok(getGrant(grants, 'vinnova-innovativa-startups-2026'), 'expected startup grant in catalog');

// --- matching: sparse profile (key figures unknown) ---
// T-008 removed the real-customer-derived formkok.example.json; a minimal inline
// company keeps the same intent (nothing known -> no silent passes).
const sparseCo = { id: 'sparse-co', name: 'Sparse Co', country: 'SE' };
const result = matchGrants(sparseCo, grants, 'sv', NOW);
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

// eurostars: partnersCountries missing -> countIn hard-rule unknown (T-006) -> needs-review
assert.equal(byId['eurostars'].status, 'needs-review');

// eic and new T-021 entries: missing key fields -> needs-review
assert.equal(byId['eic-accelerator'].status, 'needs-review');
assert.equal(byId['vinnova-test-demo-smf-2026'].status, 'needs-review');
assert.equal(byId['energimyndigheten-cetpartnership-2026'].status, 'needs-review');

// interreg: oks-partners is countIn since T-006 -> missing partner array = hard unknown
assert.equal(byId['interreg-oks'].status, 'needs-review');

// T-019: VGR vouchers now enforce region; missing region is hard unknown
assert.equal(byId['vgr-digitaliseringscheck'].status, 'needs-review');
assert.equal(byId['vgr-digitaliseringscheck'].ruleOutcomes.find((o) => o.ruleId === 'vgdc-region').status, 'unknown');

// status sorting: eligible first, ineligible last
const statusOrder = { eligible: 0, conditional: 1, 'needs-review': 2, ineligible: 3 };
const ranks = result.matches.map((m) => statusOrder[m.status]);
assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), 'matches must be sorted by status rank');

// follow-up questions collected from unknown rules
assert.ok(result.followUpQuestions.length >= 2, 'expected follow-up questions');

// --- matching: big company -> hard fails ---
const bigCo = { ...sparseCo, id: 'big', name: 'BigCo', region: 'Västra Götaland', employees: 500, revenue: 500000000, trlEstimate: 7 };
const bigResult = matchGrants(bigCo, grants, 'en', NOW);
const bigById = Object.fromEntries(bigResult.matches.map((m) => [m.grantId, m]));
assert.equal(bigById['vinnova-innovativa-startups-2026'].status, 'ineligible');
assert.equal(bigById['vinnova-test-demo-smf-2026'].status, 'ineligible');
// T-019: VGR region passes here; caps are soft priorities, so a 500-employee profile -> conditional
assert.equal(bigById['vgr-digitaliseringscheck'].status, 'conditional');
assert.equal(bigById['vgr-internationaliseringscheck'].status, 'conditional');
// eic: trl 7 passes the hard rule, but 500 employees fails the soft SME rule -> conditional
assert.equal(bigById['eic-accelerator'].status, 'conditional');
// english output
assert.ok(bigById['eic-accelerator'].recommendation.en.includes('Apply'), 'recommendation should be in English');

// --- urgency ---
const startups = getGrant(grants, 'vinnova-innovativa-startups-2026');
const urg = computeUrgency(startups, 'sv', NOW);
// D-8 corrected (T-007): Vinnova postponed the opening to 2026-10-12
assert.equal(urg.windowOpen, false);
assert.match(urg.note.sv, /2026-10-12/);
assert.match(urg.note.sv, /om 38 dagar/);

// interreg round 2026:2 open at test date (closes 2026-09-11, now 2026-09-04)
const oks = getGrant(grants, 'interreg-oks');
const urg2 = computeUrgency(oks, 'sv', NOW);
assert.equal(urg2.windowOpen, true);
assert.equal(urg2.daysToClose, 8); // ceil(7d 12h) = 8

// --- draft generation ---
const exampleSme = readCompany('../data/companies/example-sme.json');
const md = generateDraft(exampleSme, getGrant(grants, 'vinnova-innovativa-startups-2026'), 'sv');
assert.ok(md.includes('Example SME AB'), 'draft must contain company name');
assert.ok(md.includes('Example Partner ApS'), 'draft must contain partners (synthetic)');
assert.ok(md.startsWith('# Utkast till bidragsansökan'), 'draft title in Swedish');
const mdEn = generateDraft(exampleSme, getGrant(grants, 'eurostars'), 'en');
assert.ok(mdEn.startsWith('# Grant application draft'), 'draft title in English');

// --- completeness + boolean rules + extra seed companies ---
const spark = readCompany('../data/companies/nordic-spark.example.json');
const industri = readCompany('../data/companies/vastkust-industri.example.json');

assert.ok(profileCompleteness(sparseCo).score < profileCompleteness(spark).score, 'spark profile should be more complete than the sparse one');
assert.ok(profileCompleteness(spark).score >= 90, 'spark should be nearly complete');

const sparkMatch = matchGrants(spark, grants, 'sv', NOW);
const sparkById = Object.fromEntries(sparkMatch.matches.map((m) => [m.grantId, m]));
assert.equal(sparkById['vinnova-innovativa-startups-2026'].status, 'eligible', 'complete small startup should be eligible');
assert.equal(sparkById['vinnova-test-demo-smf-2026'].status, 'eligible', 'complete prototype-stage SME should fit Vinnova test/demo');
assert.equal(sparkById['energimyndigheten-cetpartnership-2026'].status, 'eligible', 'DE+NL partners satisfy CETPartnership country rule');
// T-019: Nordic Spark is a Stockholm profile, so Västra Götaland vouchers fail the hard region rule.
assert.equal(sparkById['vgr-digitaliseringscheck'].status, 'ineligible');
assert.equal(sparkById['vgr-digitaliseringscheck'].ruleOutcomes.find((o) => o.ruleId === 'vgdc-region').status, 'fail');
assert.equal(sparkById['vgr-internationaliseringscheck'].status, 'ineligible');

const industriMatch = matchGrants(industri, grants, 'en', NOW);
const industriById = Object.fromEntries(industriMatch.matches.map((m) => [m.grantId, m]));
assert.equal(industriById['vinnova-innovativa-startups-2026'].status, 'ineligible');
assert.equal(industriById['vgr-digitaliseringscheck'].status, 'conditional');
assert.equal(industriById['vgr-internationaliseringscheck'].status, 'conditional');
assert.equal(industriById['eic-accelerator'].status, 'eligible', 'TRL 7 + 220 employees passes EIC hard/soft');

const paidOut = { ...spark, distributedProfits: true };
assert.equal(matchGrant(getGrant(grants, 'vinnova-innovativa-startups-2026'), paidOut, 'sv', NOW).status, 'conditional');

const orch = orchestrate(sparseCo, grants, 'sv', NOW);
assert.equal(orch.agents.length, 7);
assert.ok(orch.briefing.spokenText.includes('Sparse Co'));
assert.ok(orch.next.length >= 1);
assert.ok(orch.stats.grants >= 13);

const deadlines = listDeadlines(grants, 'sv', { maxDays: 14, now: NOW });
assert.ok(deadlines.some((d) => d.grantId === 'interreg-oks'), 'Interreg should be in the 14-day reminder list at test date');

const briefing = generateBriefing(sparkMatch, profileCompleteness(spark), deadlines, 'en');
assert.ok(briefing.spokenText.includes('Nordic Spark'));

const aid = aidHeadroom(spark, []);
assert.equal(aid.declaredSEK, 0);
assert.equal(aid.remainingSEK, SE_DE_MINIMIS_SEK);
assert.equal(aid.warning, false);
const aidUsed = aidHeadroom({ ...spark, stateAidLast3Years: 1_800_000 }, [
  { id: 'x', companyId: spark.id, grantId: 'eurostars', status: 'awarded', lang: 'sv', createdAt: '', updatedAt: '', requestedSEK: 400_000 },
]);
assert.equal(aidUsed.warning, true);

const weights = learnWeights([
  { id: 'a', companyId: spark.id, grantId: 'eurostars', status: 'awarded', lang: 'sv', createdAt: '', updatedAt: '' },
], grants);
assert.ok(weights.grantBoost['eurostars'] > 0);
const boosted = matchGrant(getGrant(grants, 'eurostars'), spark, 'sv', NOW, weights);
const base = matchGrant(getGrant(grants, 'eurostars'), spark, 'sv', NOW);
assert.ok(boosted.score >= base.score);

const plan = buildStrategy(sparkMatch, profileCompleteness(spark), aid, 'sv', NOW);
assert.equal(plan.phases.length, 3);
assert.ok(plan.reportMarkdown.includes('Nordic Spark AB'));
assert.ok(plan.reportMarkdown.includes('· 2026-09-04'), 'T-034: strategy report uses injected now');
assert.ok(plan.phases[0].matches.some((m) => m.grantId === 'vinnova-innovativa-startups-2026'));

const ics = toIcs(deadlines, 'sv', NOW);
assert.ok(ics.includes('BEGIN:VCALENDAR'));
assert.ok(ics.includes('interreg-oks@salesos-grants'));
assert.ok(ics.includes('DTSTART;VALUE=DATE:20260911'), 'T-030: Interreg event uses the catalog close date');
assert.ok(!ics.includes('DTSTART;VALUE=DATE:20260912'), 'T-030: rounded countdown must not move the deadline a day late');

assert.ok(defaultChecklist(getGrant(grants, 'eurostars')).some((i) => i.id === 'consortium'));
assert.ok(defaultChecklist(getGrant(grants, 'fou-avdrag')).some((i) => i.id === 'time-logs'));

const preview = previewDispatch(grants, [{ id: 'h1', url: 'http://example.test/hook', thresholdDays: 14, createdAt: '' }], 'sv', NOW);
assert.equal(preview.length, 1);
assert.ok(preview[0].reminders.some((r) => r.grantId === 'interreg-oks'));

// --- API server (ephemeral port) ---
const server = createServer({});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const get = (p) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: p }, (res) => {
    let data = '';
    res.on('data', (c) => (data += c));
    res.on('end', () => resolve({ status: res.statusCode, body: data }));
  }).on('error', reject);
});
const health = await get('/health');
assert.equal(health.status, 200);
assert.ok(JSON.parse(health.body).ok);
assert.ok(JSON.parse(health.body).agents.includes('match'));
assert.ok(JSON.parse(health.body).agents.includes('strategy'));
const list = await get('/v1/grants?lang=en');
assert.equal(JSON.parse(list.body).length, grants.length);
const home = await get('/');
assert.equal(home.status, 200);
assert.ok(home.body.includes('SalesOS Grants'));
assert.ok(home.body.includes('/app.js'));
const css = await get('/styles.css');
assert.equal(css.status, 200);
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
const matchRes = await post('/v1/match', { company: sparseCo, lang: 'sv' });
assert.equal(matchRes.status, 200);
assert.equal(JSON.parse(matchRes.body).matches.length, grants.length);
const draftRes = await post('/v1/draft', { company: sparseCo, grantId: 'eurostars', lang: 'en' });
assert.equal(draftRes.status, 200);
assert.ok(JSON.parse(draftRes.body).markdown.includes('Eurostars'));
server.close();

// --- persistence + applications API (isolated runtime dir) ---
process.env.SALESOS_GRANTS_RUNTIME_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-rt-'));
const persistServer = createServer({});
await new Promise((resolve) => persistServer.listen(0, '127.0.0.1', resolve));
const p2 = persistServer.address().port;
const post2 = (p, payload, method = 'POST') => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: p2, path: p, method, headers: { 'Content-Type': 'application/json' } }, (res) => {
    let data = '';
    res.on('data', (c) => (data += c));
    res.on('end', () => resolve({ status: res.statusCode, body: data }));
  });
  req.on('error', reject);
  req.end(payload ? JSON.stringify(payload) : '');
});
const get2 = (p) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port: p2, path: p }, (res) => {
    let data = '';
    res.on('data', (c) => (data += c));
    res.on('end', () => resolve({ status: res.statusCode, body: data }));
  }).on('error', reject);
});
const companies = JSON.parse((await get2('/v1/companies')).body);
assert.ok(companies.length >= 3, 'seed companies should be listed');
const orchRes = await get2('/v1/orchestrate?companyId=nordic-spark&lang=en');
assert.equal(orchRes.status, 200);
assert.equal(JSON.parse(orchRes.body).company.id, 'nordic-spark');
const created = await post2('/v1/applications', { companyId: 'nordic-spark', grantId: 'eurostars', status: 'drafting' });
assert.equal(created.status, 201);
assert.ok(JSON.parse(created.body).checklist.some((i) => i.id === 'consortium'));
const patched = await post2('/v1/applications/' + JSON.parse(created.body).id, { status: 'submitted' }, 'PATCH');
assert.equal(patched.status, 200);
assert.equal(JSON.parse(patched.body).status, 'submitted');
const cal = await get2('/v1/calendar.ics?days=14&now=2026-09-04T12:00:00Z');
assert.equal(cal.status, 200);
assert.ok(cal.body.includes('BEGIN:VCALENDAR'));
const strat = await get2('/v1/strategy?companyId=nordic-spark&lang=sv');
assert.equal(strat.status, 200);
assert.equal(JSON.parse(strat.body).phases.length, 3);
const aidRes = await get2('/v1/aid?companyId=nordic-spark');
assert.equal(JSON.parse(aidRes.body).companyId, 'nordic-spark');
const apps = JSON.parse((await get2('/v1/applications?companyId=nordic-spark')).body);
assert.equal(apps.length, 1);
const saved = await post2('/v1/companies/nordic-spark', { ...spark, employees: 8 }, 'PUT');
assert.equal(saved.status, 200);
assert.equal(JSON.parse(saved.body).employees, 8);
persistServer.close();

console.log(`✔ All smoke tests passed (${grants.length} grants, match, urgency, draft, API, agents, pipeline).`);
