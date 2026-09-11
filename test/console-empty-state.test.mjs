/**
 * T-042: the agent console must stay usable when no company profile exists.
 *
 * A packaged install (`npm i github:GuyverX2/salesos-grants`) ships no
 * `data/companies`, so `/v1/companies` is empty and every company-scoped call
 * fails. The console has to show a create-profile view instead of a generic
 * error. This test loads `web/app.js` against a minimal DOM shim with fetch
 * stubbed to fail, and asserts what the user would actually see.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const appSource = fs.readFileSync(
  fileURLToPath(new URL('../web/app.js', import.meta.url)),
  'utf8',
);

/** Keys the console reads from the global scope; restored by the caller. */
const SHIMMED = ['document', 'window', 'location', 'localStorage', 'FormData', 'requestAnimationFrame', 'fetch'];

/**
 * Boot the console with every request failing (the no-backend / no-profile case).
 * Globals stay patched until `restore()` is called by the test.
 */
function loadConsole() {
  const root = { innerHTML: '' };
  const calls = [];
  const shim = {
    document: {
      addEventListener() {},
      getElementById: () => root,
      querySelector: () => null,
      documentElement: {},
      title: '',
    },
    window: { addEventListener() {} },
    location: { hash: '#/' },
    localStorage: { getItem: () => null, setItem() {} },
    FormData: class {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    fetch: async (url) => {
      calls.push(String(url));
      throw new Error('offline');
    },
  };
  const previous = new Map(SHIMMED.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const k of SHIMMED) {
    Object.defineProperty(globalThis, k, { value: shim[k], configurable: true, writable: true });
  }
  try {
    new Function(appSource)();
  } catch (err) {
    restore(previous);
    throw err;
  }
  return {
    root,
    calls,
    restore: () => restore(previous),
  };
}

function restore(previous) {
  for (const [key, descriptor] of previous) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 25));

test('T-042: with no company profile the console renders a create-profile view', async () => {
  const app = loadConsole();
  try {
    await tick();
    assert.match(app.root.innerHTML, /data-onboard/, 'the onboarding form must be rendered');
    assert.match(app.root.innerHTML, /Skapa den första företagsprofilen|Create the first company profile/);
    assert.ok(!/Något gick fel|Something went wrong/.test(app.root.innerHTML), 'no generic error banner');
  } finally {
    app.restore();
  }
});

test('T-042: the onboarding form collects exactly what /v1/companies requires', async () => {
  const app = loadConsole();
  try {
    await tick();
    const html = app.root.innerHTML;
    assert.match(html, /name="name"/, 'name');
    assert.match(html, /name="id"/, 'id');
    assert.match(html, /name="country"/, 'country');
    assert.match(html, /value="SE"/, 'SE is the sensible default country');
    assert.ok(!/data-profile/.test(html), 'the full profile form needs an existing company');
  } finally {
    app.restore();
  }
});
