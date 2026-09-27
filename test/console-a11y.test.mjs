/**
 * A11Y-001: the console re-renders by replacing the whole body, which used to
 * destroy keyboard focus and announce nothing. These tests pin the contract:
 * a skip link, semantic + current-marked navigation, a polite live region for
 * toasts, and focus that is either restored to the same control or moved to
 * the main region when the view changes.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { SHIMMED, TRUE_GLOBALS, tick, appSource, loadConsole } from './helpers/console-harness.mjs';

const COMPANIES = [{ id: 'acme', name: 'Acme AB' }];

after(() => {
  for (const k of SHIMMED) {
    const d = TRUE_GLOBALS.get(k);
    if (d) Object.defineProperty(globalThis, k, d);
    else delete globalThis[k];
  }
});

test('the shell exposes a skip link, a labelled nav and a polite live region', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  const html = app.root.innerHTML;
  assert.match(html, /class="skip-link" href="#main"/, 'a skip link is the first focusable element');
  assert.match(html, /<main class="main" id="main" tabindex="-1">/, 'the skip target exists and is focusable');
  assert.match(html, /<nav class="nav" aria-label="[^"]+"/, 'the sidebar is a labelled landmark, not a bare aside');
  assert.match(html, /role="status" aria-live="polite"/, 'toasts land in a live region that is always present');
  assert.doesNotMatch(html, /<aside class="nav"/);
  app.restore();
});

test('exactly one navigation item is marked as the current page', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  const current = app.root.innerHTML.match(/aria-current="page"/g) || [];
  assert.equal(current.length, 1, 'the active view is announced once');
  assert.match(app.root.innerHTML, /data-go="home" aria-current="page"/);
  app.restore();
});

test('the language buttons report their pressed state', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  assert.match(app.root.innerHTML, /data-lang="sv" aria-pressed="true"/);
  assert.match(app.root.innerHTML, /data-lang="en" aria-pressed="false"/);
  app.restore();
});

test('decorative nav glyphs are hidden from assistive technology', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  assert.match(app.root.innerHTML, /<span class="glyph" aria-hidden="true">01<\/span>/);
  app.restore();
});

test('changing view moves focus to the main region', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  app.stubElement('.main');
  app.setActive({ 'data-go': 'catalog' });
  await app.navigate('#/catalog');
  await tick();
  assert.ok(app.focusCalls.includes('.main'), 'a new view starts at the top of the new content');
  app.restore();
});

test('a re-render inside the same view returns focus to the control that was used', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  await app.navigate('#/catalog');
  await tick();
  app.focusCalls.length = 0;
  app.stubElement('[data-type="regional"]');
  app.setActive({ 'data-type': 'regional' });
  await app.click('[data-type]', { 'data-type': 'regional' });
  await tick();
  assert.deepEqual(app.focusCalls, ['[data-type="regional"]'], 'the filter chip keeps focus across the re-render');
  app.restore();
});

test('a render with nothing focused does not steal focus', async () => {
  const app = loadConsole({ companies: COMPANIES });
  await tick();
  app.stubElement('.main');
  app.setActive(null);
  await app.click('[data-type]', { 'data-type': 'national' });
  await tick();
  assert.deepEqual(app.focusCalls, [], 'no focus call when the user was not on a control and the view is unchanged');
  app.restore();
});

test('the accessibility strings are translated, not hardcoded Swedish', () => {
  for (const key of ['a11y.skip', 'a11y.nav', 'a11y.company']) {
    const line = appSource.split('\n').find((l) => l.includes(`'${key}':`));
    assert.ok(line, `${key} is defined`);
    assert.match(line, /sv: '[^']+'/, `${key} has a Swedish string`);
    assert.match(line, /en: '[^']+'/, `${key} has an English string`);
  }
});
