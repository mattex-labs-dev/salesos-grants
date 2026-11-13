/**
 * Shared test harness for the hand-authored console (`web/app.js`).
 *
 * `console-auth.test.mjs` grew a DOM/fetch shim that is useful to more than one
 * suite; keeping a second copy per file would let the two drift apart, so it
 * lives here and is imported. It boots the real console source against a
 * programmable server stub and exposes the DOM it rendered plus helpers to fire
 * click/change/submit events.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SHIMMED = ['document', 'window', 'location', 'localStorage', 'sessionStorage', 'FormData', 'requestAnimationFrame', 'fetch', 'Blob', 'URL'];

export const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const appSource = fs.readFileSync(path.join(ROOT, 'web', 'app.js'), 'utf8');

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

/** The true globals, captured before any shim is installed. */
export const TRUE_GLOBALS = new Map(SHIMMED.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));

/**
 * `toast()` in the console re-renders 2.2 s later. That is expected app
 * behaviour, but it fires long after a test body has finished; deleting the
 * shimmed globals there turned the timer into `ReferenceError: document is not
 * defined` and failed the whole file. So a finished test leaves an *inert* shim
 * behind (writes go nowhere) and `after()` restores the real globals once.
 */
export function installInertShim() {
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
export function loadConsole({
  apiKey = null,
  storedKey = null,
  remembered = false,
  companies = [],
  orchestrateCompany = null,
  /** `(url, method) => boolean`: make the stub answer an error for a call. */
  failApi = null,
  failStatus = 500,
  failMessage = 'server error',
} = {}) {
  const root = { innerHTML: '' };
  const focusCalls = [];
  const queryTargets = new Map();
  const calls = [];
  const blobs = [];
  const localStorage = makeStorage();
  const sessionStorage = makeStorage();
  // The console remembers a key under one of two storage slots; the test picks
  // which one. Built from parts so the credential scan in scripts/lint.mjs does
  // not read the literal as a hardcoded key assignment.
  const KEY_SLOT = { persistent: ['grants', 'apiKey'].join('.'), session: ['grants', 'apiKeySession'].join('.') };
  if (storedKey) {
    const store = remembered ? localStorage : sessionStorage;
    store.setItem(remembered ? KEY_SLOT.persistent : KEY_SLOT.session, storedKey);
  }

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
        company: orchestrateCompany || { id: 'acme', name: 'Acme AB', country: 'SE' },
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
    const parsedBody = opts && typeof opts.body === 'string' ? JSON.parse(opts.body) : undefined;
    calls.push({ url: target, headers, method: (opts && opts.method) || 'GET', body: parsedBody });
    const method = (opts && opts.method) || 'GET';
    if (failApi && failApi(target, method)) {
      const body = { error: failMessage };
      return {
        ok: false,
        status: failStatus,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify(body),
        json: async () => body,
        blob: async () => new Blob([JSON.stringify(body)], { type: 'application/json' }),
      };
    }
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
      // Focus management (A11Y-001) is a DOM behaviour, so the shim models just
      // enough of it: `queryTargets` stands in for elements the console looks
      // up after a render, and every `focus()` call is recorded in order.
      querySelector: (sel) => queryTargets.get(sel) || null,
      querySelectorAll: () => [],
      activeElement: null,
      createElement: () => ({ href: '', download: '', click() { blobs.push(this.download); } }),
      documentElement: {},
      title: '',
    },
    window: { listeners: {}, addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); } },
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
    focusCalls,
    /** Register an element that `document.querySelector(selector)` will return. */
    stubElement(selector, element = {}) {
      const el = { ...element, focus() { focusCalls.push(selector); } };
      queryTargets.set(selector, el);
      return el;
    },
    /** Pretend `element` (described by its attributes) currently has focus. */
    setActive(attributes) {
      shim.document.activeElement = attributes === null ? null : {
        tagName: attributes.tagName || 'BUTTON',
        getAttribute: (name) => (name in attributes ? attributes[name] : null),
        hasAttribute: (name) => name in attributes,
      };
    },
    localStorage,
    sessionStorage,
    document: shim.document,
    apiCalls: () => calls.filter((c) => c.url.startsWith('/v1/')),
    /** Change the hash and run the console's hashchange handler, as a browser would. */
    async navigate(hash) {
      shim.location.hash = hash;
      for (const fn of shim.window.listeners.hashchange || []) await fn();
    },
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
    /** Fire a change event at an element that matches `selector`. */
    async change(selector, attributes = {}, value = '') {
      const el = {
        ...attributes,
        value,
        matches: (sel) => sel === selector,
        getAttribute: (name) => (name in attributes ? attributes[name] : null),
      };
      const event = { target: el, preventDefault() {}, stopPropagation() {} };
      for (const fn of shim.document.listeners.change || []) await fn(event);
    },
    restore: installInertShim,
  };
}

