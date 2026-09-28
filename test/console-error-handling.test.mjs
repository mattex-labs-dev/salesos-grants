/**
 * The console must tell the user when a mutation failed.
 *
 * Every mutating interaction (track, delete, status change, checklist tick,
 * requested amount, profile save) lived inside a bare `async` DOM listener that
 * awaited `api(...)` without a catch. A 400 from validation or a 500 from the
 * server therefore rejected into an unhandled promise: nothing was rendered,
 * no message was shown, and the interaction looked like it had succeeded.
 * `guard()` in `web/app.js` now reports the server's message through the toast.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { appSource, installInertShim, loadConsole, tick, TRUE_GLOBALS } from './helpers/console-harness.mjs';

after(() => {
  for (const [k, d] of TRUE_GLOBALS) {
    if (d) Object.defineProperty(globalThis, k, d);
  }
});

test('every async DOM listener is wrapped so a rejected call cannot be silent', () => {
  const listeners = [...appSource.matchAll(/document\.addEventListener\('(\w+)', ([^\n]*)/g)];
  assert.ok(listeners.length >= 4, 'the console registers its handlers on document');
  for (const [, type, tail] of listeners) {
    if (!tail.includes('async')) continue; // a synchronous handler cannot reject
    assert.ok(tail.includes('guard('), `the async '${type}' listener must be wrapped in guard()`);
  }
});

test('a failed mutation renders the server error instead of failing silently', async () => {
  const app = loadConsole({
    companies: [{ id: 'acme', name: 'Acme AB', country: 'SE' }],
    failApi: (url, method) => method === 'POST' && url.startsWith('/v1/applications'),
    failStatus: 400,
    failMessage: 'grantId is required',
  });
  try {
    await tick();
    await app.click('[data-track]', { 'data-track': 'vinnova-test-demo-smf-2026' });
    await tick();
    assert.match(app.root.innerHTML, /grantId is required/, 'the server message reaches the user');
  } finally {
    app.restore();
  }
});

test('an unhandled rejection is not produced by a failing mutation', async () => {
  const rejections = [];
  const onRejection = (err) => rejections.push(err);
  process.on('unhandledRejection', onRejection);
  const app = loadConsole({
    companies: [{ id: 'acme', name: 'Acme AB', country: 'SE' }],
    failApi: (url, method) => method === 'DELETE',
    failStatus: 500,
    failMessage: 'runtime state is busy; retry the operation',
  });
  try {
    await tick();
    await app.click('[data-del]', { 'data-del': 'app-1' });
    await tick();
    await tick();
    assert.deepEqual(rejections, [], 'a failed delete must not reach the unhandled-rejection handler');
    assert.match(app.root.innerHTML, /runtime state is busy/);
  } finally {
    process.off('unhandledRejection', onRejection);
    app.restore();
  }
});

test('the inert shim is available for late toast timers', () => {
  installInertShim();
  assert.equal(typeof globalThis.document.getElementById, 'function');
});
