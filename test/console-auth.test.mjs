/**
 * T-053: the console against a key-protected deployment.
 *
 * `SALESOS_GRANTS_API_KEY` is required for the public host (T-052 runbook §3),
 * but the console sent no `x-api-key`: every `/v1/*` call returned 401, the two
 * download links (`/v1/report`, `/v1/calendar.ics`) were plain `<a href>` and so
 * could never carry a header, and a 401 collapsed into the "create the first
 * company profile" view — the user was told their data was missing when in fact
 * they were not authenticated.
 *
 * These tests load the real `web/app.js` into a DOM shim (same technique as
 * `console-empty-state.test.mjs`) and drive it against a stubbed server that
 * behaves like a key-protected one. What a browser does with the rendering is
 * not asserted (no browser here); the request wiring, the view selection and the
 * storage decisions are.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServer } from '../lib/api/server.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const appSource = fs.readFileSync(path.join(ROOT, 'web', 'app.js'), 'utf8');

const SHIMMED = ['document', 'window', 'location', 'localStorage', 'sessionStorage', 'FormData', 'requestAnimationFrame', 'fetch', 'Blob', 'URL'];

/** A tiny storage stub, optionally throwing like a blocked/private context. */
function makeStorage(blocked = false) {
  const map = new Map();
  const guard = () => {
    if (blocked) throw new Error('storage blocked');
  };
  return {
    getItem: (k) => (guard(), map.has(k) ? map.get(k) : null),
    setItem: (k, v) => (guard(), map.set(k, String(v))),
    removeItem: (k) => (guard(), map.delete(k)),
    __map: map,
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

/** The true globals, captured before any shim is installed. */
const TRUE_GLOBALS = new Map(SHIMMED.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));

/**
 * `toast()` in the console re-renders 2.2 s later. That is expected app
 * behaviour, but it fires long after a test body has finished; deleting the
 * shimmed globals there turned the timer into `ReferenceError: document is not
 * defined` and failed the whole file. So a finished test leaves an *inert* shim
 * behind (writes go nowhere) and `after()` restores the real globals once.
 */
function installInertShim() {
  const sink = { innerHTML: '' };
  const inert = {
    document: { addEventListener() {}, getElementById: () => sink, querySelector: () => null, createElement: () => ({ click() {} }), documentElement: {}, title: '' },
    window: { addEventListener() {} },
    location: { hash: '#/' },
    localStorage: makeStorage(),
    sessionStorage: makeStorage(),
    FormData: class {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    fetch: async () => ({ ok: false, status: 503, text: async () => '{}', json: async () => ({}), blob: async () => new Blob([]) }),
    Blob,
    URL,
  };
  for (const k of SHIMMED) Object.defineProperty(globalThis, k, { value: inert[k], configurable: true, writable: true });
}

/**
 * Boot `web/app.js` with a programmable server stub.
 *
 * @param apiKey            the key the stubbed deployment expects (null ⇒ open)
 * @param storedKey         key already in storage
 * @param remembered        whether `storedKey` sits in localStorage (vs session)
 * @param companies         payload for GET /v1/companies
 */
function loadConsole({ apiKey = null, storedKey = null, remembered = false, companies = [] } = {}) {
  const root = { innerHTML: '' };
  const calls = [];
  const blobs = [];
  const localStorage = makeStorage();
  const sessionStorage = makeStorage();
  if (storedKey) (remembered ? localStorage : sessionStorage).setItem(remembered ? 'grants.apiKey' : 'grants.apiKeySession', storedKey);

  const json = (body) => ({
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify(body),
    json: async () => body,
    blob: async () => new Blob([JSON.stringify(body)], { type: 'application/json' }),
  });
  const unauthorized = () => ({
    ok: false,
    status: 401,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify({ error: 'missing or invalid x-api-key' }),
    json: async () => ({ error: 'missing or invalid x-api-key' }),
    blob: async () => new Blob(['{}'], { type: 'application/json' }),
  });

  const payloadFor = (url) => {
    if (url.startsWith('/health')) return { ok: true, apiKeyRequired: Boolean(apiKey), hostMode: false };
    if (url.startsWith('/v1/companies')) return companies;
    if (url.startsWith('/v1/grants')) return [];
    if (url.startsWith('/v1/stats')) return { grants: 0, openWindows: 0 };
    if (url.startsWith('/v1/orchestrate')) {
      return {
        company: { id: 'acme', name: 'Acme AB' },
        completeness: { score: 0, missing: [] },
        stats: { grants: 0, openWindows: 0, closingSoon: 0, applications: 0 },
        next: [],
        agents: [],
      };
    }
    if (url.startsWith('/v1/reminders')) return [];
    if (url.startsWith('/v1/freshness')) return { checkedOn: null, stale: [], rows: [] };
    if (url.startsWith('/v1/match')) return { matches: [], questions: [] };
    if (url.startsWith('/v1/applications')) return [];
    if (url.startsWith('/v1/draft')) return { markdown: '# draft' };
    if (url.startsWith('/v1/report')) return { markdown: '# report' };
    if (url.startsWith('/v1/calendar.ics')) return { ics: 'BEGIN:VCALENDAR' };
    return {};
  };

  const fetchStub = async (url, opts = {}) => {
    const target = String(url);
    const headers = (opts && opts.headers) || {};
    calls.push({ url: target, headers, method: (opts && opts.method) || 'GET' });
    const isApi = target.startsWith('/v1/');
    if (isApi && apiKey) {
      const presented = headers['x-api-key'];
      if (presented !== apiKey) return unauthorized();
    }
    // The console reads `.json()` for /health and `.text()`/`.blob()` elsewhere.
    return json(payloadFor(target));
  };

  const shim = {
    document: {
      listeners: {},
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      getElementById: () => root,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ href: '', download: '', click() { blobs.push(this.download); } }),
      documentElement: {},
      title: '',
    },
    window: { addEventListener() {} },
    location: { hash: '#/' },
    localStorage,
    sessionStorage,
    FormData: class {
      constructor(form) { this.form = form; }
      get(name) { return (this.form && this.form.__fields && this.form.__fields[name]) ?? null; }
    },
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    fetch: fetchStub,
    Blob,
    URL,
  };
  const previous = new Map(SHIMMED.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const k of SHIMMED) Object.defineProperty(globalThis, k, { value: shim[k], configurable: true, writable: true });
  try {
    new Function(appSource)();
  } catch (err) {
    for (const [k, d] of previous) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
    throw err;
  }
  return {
    root,
    calls,
    blobs,
    localStorage,
    sessionStorage,
    document: shim.document,
    apiCalls: () => calls.filter((c) => c.url.startsWith('/v1/')),
    /** Fire a submit event at a selector-matching element. */
    async submit(selector, fields) {
      const form = { __fields: fields, closest: (sel) => (sel === selector ? form : null) };
      const event = { target: form, preventDefault() {} };
      for (const fn of shim.document.listeners.submit || []) await fn(event);
    },
    /** Fire a click event at an element that matches `selector`. */
    async click(selector, attributes = {}) {
      const el = {
        ...attributes,
        closest: (sel) => (sel === selector ? el : null),
        getAttribute: (name) => (name in attributes ? attributes[name] : null),
      };
      const event = { target: el, preventDefault() {}, stopPropagation() {} };
      for (const fn of shim.document.listeners.click || []) await fn(event);
    },
    restore: installInertShim,
  };
}

// ------------------------------------------------------------- the source rules

test('T-053: no /v1 link is a plain href, and every fetch can carry the key', () => {
  // A navigation cannot carry a header, so a download must never be an <a href>.
  assert.ok(!/href="\/v1\//.test(appSource), 'no headerless /v1 link may exist in the console');

  // Every fetch call site must be either the API wrapper (key via authHeaders),
  // the download helper (same) or the open /health probe. A new call site that
  // forgets the key would show up here.
  const sites = [...appSource.matchAll(/fetch\(/g)].map((m) => appSource.slice(m.index, m.index + 420));
  assert.equal(sites.length, 3, 'expected exactly three fetch call sites');
  for (const site of sites) {
    const carriesKey = site.includes('authHeaders(') || site.includes("'/health'");
    assert.ok(carriesKey, `a fetch call site does not attach the access key: ${site.slice(0, 90)}…`);
  }
});

// --------------------------------------------------------------- the unlock view

test('T-053: a key-protected deployment asks for the key instead of showing an empty state', async () => {
  const app = loadConsole({ apiKey: 's3cret-key', companies: [] });
  try {
    await tick();
    const html = app.root.innerHTML;
    assert.match(html, /data-unlock/, 'the unlock form must be rendered');
    assert.match(html, /type="password"/, 'the key field is a password field');
    assert.match(html, /Lås upp konsolen|Unlock the console/);
    assert.ok(!/data-onboard/.test(html), 'the console must not blame missing data for a 401');
    assert.ok(!/data-profile/.test(html), 'and must not offer the profile form either');
    assert.equal(app.apiCalls().length, 0, 'no /v1 call is worth making before the key is known');
  } finally {
    app.restore();
  }
});

test('T-053: the unlock form stores the key for the tab by default and on request remembers it', async () => {
  const tabOnly = loadConsole({ apiKey: 'k1' });
  try {
    await tick();
    await tabOnly.submit('[data-unlock]', { key: 'k1', remember: null });
    await tick();
    assert.equal(tabOnly.sessionStorage.__map.get('grants.apiKeySession'), 'k1', 'kept for the tab');
    assert.equal(tabOnly.localStorage.__map.has('grants.apiKey'), false, 'not written to disk without consent');
    assert.ok(!/data-unlock/.test(tabOnly.root.innerHTML), 'the console is unlocked');
    assert.equal(tabOnly.apiCalls().length > 0, true, 'and it now loads data');
  } finally {
    tabOnly.restore();
  }

  const remembered = loadConsole({ apiKey: 'k2' });
  try {
    await tick();
    await remembered.submit('[data-unlock]', { key: 'k2', remember: '1' });
    await tick();
    assert.equal(remembered.localStorage.__map.get('grants.apiKey'), 'k2', 'remembered on this device');
    assert.equal(remembered.sessionStorage.__map.has('grants.apiKeySession'), false);
  } finally {
    remembered.restore();
  }
});

test('T-053: with a stored key every /v1 request carries it, and no request carries it in the URL', async () => {
  const app = loadConsole({ apiKey: 'stored-key', storedKey: 'stored-key', companies: [] });
  try {
    await tick();
    const calls = app.apiCalls();
    assert.ok(calls.length > 0);
    for (const call of calls) {
      assert.equal(call.headers['x-api-key'], 'stored-key', `${call.url} must carry the key`);
      assert.ok(!call.url.includes('stored-key'), `${call.url} must not carry the key in the URL`);
      assert.ok(!call.url.includes('api-key='), 'nothing key-like may appear in a query string');
    }
    assert.ok(!/data-unlock/.test(app.root.innerHTML), 'a stored key needs no unlock view');
  } finally {
    app.restore();
  }
});

test('T-053: a wrong key is reported as a key problem, and the console stays usable after a correct one', async () => {
  const app = loadConsole({ apiKey: 'right-key', storedKey: 'wrong-key' });
  try {
    await tick();
    assert.match(app.root.innerHTML, /data-unlock/, 'the 401 must lead to the unlock view');
    assert.match(app.root.innerHTML, /avvisade nyckeln|rejected the key/, 'and say the key was rejected');

    await app.submit('[data-unlock]', { key: 'right-key' });
    await tick();
    assert.ok(!/data-unlock/.test(app.root.innerHTML), 'a correct key unlocks');
    assert.ok(!/avvisade nyckeln|rejected the key/.test(app.root.innerHTML), 'and clears the rejection note');
  } finally {
    app.restore();
  }
});

test('T-053: locking clears the key and returns to the unlock view', async () => {
  const app = loadConsole({ apiKey: 'a-key', storedKey: 'a-key', remembered: true });
  try {
    await tick();
    assert.match(app.root.innerHTML, /data-lock/, 'a key-protected deployment offers a lock control');
    await app.click('[data-lock]');
    await tick();
    assert.equal(app.localStorage.__map.has('grants.apiKey'), false, 'the stored key is removed');
    assert.equal(app.sessionStorage.__map.has('grants.apiKeySession'), false);
    assert.match(app.root.innerHTML, /data-unlock/, 'and the console asks again');
  } finally {
    app.restore();
  }
});

test('T-053: downloads go through fetch so the key travels in a header', async () => {
  const app = loadConsole({ apiKey: 'dl-key', storedKey: 'dl-key', companies: [{ id: 'acme', name: 'Acme AB' }] });
  try {
    await tick();
    await app.click('[data-dl-url]', { 'data-dl-url': '/v1/report?companyId=acme&lang=sv', 'data-dl-name': 'strategi.md' });
    await tick();
    const report = app.calls.find((c) => c.url.startsWith('/v1/report'));
    assert.ok(report, 'the report is fetched');
    assert.equal(report.headers['x-api-key'], 'dl-key', 'with the key in a header');
    assert.deepEqual(app.blobs, ['strategi.md'], 'and saved under its own file name');

    await app.click('[data-dl-url]', { 'data-dl-url': '/v1/calendar.ics?days=45&lang=sv', 'data-dl-name': 'bidragskalender.ics' });
    await tick();
    assert.deepEqual(app.blobs, ['strategi.md', 'bidragskalender.ics']);
  } finally {
    app.restore();
  }
});

test('T-053: a deployment without a key is untouched', async () => {
  const app = loadConsole({ apiKey: null, companies: [] });
  try {
    await tick();
    assert.ok(!/data-unlock/.test(app.root.innerHTML), 'no key required ⇒ no unlock view');
    assert.ok(!/data-lock/.test(app.root.innerHTML), 'and no lock control');
    assert.match(app.root.innerHTML, /data-onboard/, 'the T-042 empty state still applies');
    for (const call of app.apiCalls()) {
      assert.equal(call.headers['x-api-key'], undefined, 'no key is invented');
    }
  } finally {
    app.restore();
  }
});

test('T-053: storage that throws (private mode) does not break the console', async () => {
  const app = loadConsole({ apiKey: 'p-key' });
  // A locked-down context: both stores throw on every access. The entered key
  // must still work for this page load (in-memory fallback), and the failed
  // remember-write must not throw into the submit handler.
  try {
    app.localStorage.setItem = () => { throw new Error('blocked'); };
    app.localStorage.getItem = () => { throw new Error('blocked'); };
    app.localStorage.removeItem = () => { throw new Error('blocked'); };
    app.sessionStorage.setItem = () => { throw new Error('blocked'); };
    app.sessionStorage.getItem = () => { throw new Error('blocked'); };
    app.sessionStorage.removeItem = () => { throw new Error('blocked'); };
    await tick();
    await app.submit('[data-unlock]', { key: 'p-key', remember: '1' });
    await tick();
    assert.ok(app.apiCalls().some((c) => c.headers['x-api-key'] === 'p-key'), 'the key still works for this page load');
    assert.ok(!/data-unlock/.test(app.root.innerHTML), 'and the console is unlocked for this page load');
  } finally {
    app.restore();
  }
});

// ------------------------------------------------------------------- the server

const ENV = ['SALESOS_GRANTS_API_KEY', 'SALESOS_GRANTS_RUNTIME_DIR'];
const ORIGINAL = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
let tmpRoot;

before(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-console-auth-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = path.join(tmpRoot, 'runtime');
});

after(() => {
  for (const k of ENV) {
    if (ORIGINAL[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL[k];
  }
  // Restore the real globals. Globals that Node does not define at all
  // (`document`, `window`, …) keep the inert shim instead of being deleted:
  // `toast()` schedules a render 2.2 s out, and a late timer that finds the
  // global missing throws `ReferenceError: document is not defined`, which the
  // runner reports as a failed file. The shim is inert, and this process ends
  // right after, so nothing else can observe it.
  for (const [k, d] of TRUE_GLOBALS) {
    if (d) Object.defineProperty(globalThis, k, d);
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

/** Read a URL with node:http — never the global fetch, which the console shim replaces. */
function httpGet(port, requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: requestPath, method: 'GET' }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('T-053: /health says whether a key is required, and never leaks the key', async () => {
  delete process.env.SALESOS_GRANTS_API_KEY;
  const open = createServer({});
  await new Promise((r) => open.listen(0, '127.0.0.1', r));
  const openRaw = await httpGet(open.address().port, '/health');
  await new Promise((r) => open.close(r));
  assert.equal(openRaw.status, 200);
  assert.equal(JSON.parse(openRaw.body).apiKeyRequired, false);

  const secret = 'health-probe-secret-value';
  const guarded = createServer({ apiKey: secret });
  await new Promise((r) => guarded.listen(0, '127.0.0.1', r));
  const guardedRaw = await httpGet(guarded.address().port, '/health');
  await new Promise((r) => guarded.close(r));
  assert.equal(JSON.parse(guardedRaw.body).apiKeyRequired, true);
  assert.ok(!guardedRaw.body.includes(secret), 'the key value must never appear in /health');
  assert.ok(!/apiKey[:"]/.test(guardedRaw.body.replace(/apiKeyRequired/g, '')), 'only the boolean is reported');
});
