/**
 * T-054: the console must stay renderable under a style policy without
 * `'unsafe-inline'`.
 *
 * `style-src` in the response policy has no inline exemption any more (T-052
 * needed one: 19 inline `style` attributes plus an inline style block in
 * `web/index.html`). That only holds while the markup keeps its hands off inline
 * styling, so this suite asserts the markup side — a `style="…"` attribute, an
 * inline `<style>` block or an inline event handler coming back would otherwise
 * silently break the console in a real browser, which is exactly the kind of
 * failure this repository cannot see without a browser.
 *
 * Comments that *describe* the rule (this file, `web/styles.css`, `web/index.html`
 * and `src/api/server.ts`) are stripped before searching, so documentation can
 * name the forbidden constructs without tripping the check.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => fs.readFileSync(`${ROOT}${rel}`, 'utf8');

/** Remove comments so prose about a construct is not mistaken for the construct. */
const stripComments = (source) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, '')      // /* css + js block comments */
    .replace(/<!--[\s\S]*?-->/g, '')       // html comments
    .replace(/^\s*\/\/.*$/gm, '');         // js line comments

const appJs = read('web/app.js');
const indexHtml = read('web/index.html');
const stylesCss = read('web/styles.css');

// ---------------------------------------------------------------- the markup

test('T-054: no inline style attribute, style block or event handler in web/', () => {
  const files = { 'web/app.js': appJs, 'web/index.html': indexHtml, 'web/styles.css': stylesCss };
  for (const [name, source] of Object.entries(files)) {
    const code = stripComments(source);
    assert.ok(!/\sstyle\s*=/i.test(code), `${name}: no style attribute may exist`);
    assert.ok(!/<style[\s>]/i.test(code), `${name}: no inline style block may exist`);
    for (const handler of ['onclick', 'onsubmit', 'onchange', 'oninput', 'onload', 'onerror']) {
      assert.ok(!new RegExp(`\\s${handler}\\s*=`, 'i').test(code), `${name}: no inline ${handler} handler`);
    }
  }
  // The stylesheet is where styling lives, so it must actually contain the rules
  // the console leans on (a deletion here would otherwise be silent markup drift).
  for (const cls of ['mt-4', 'mt-8', 'mt-16', 'mb-16', 'my-16', 'spacer', 'w-full', 'uppercase', 'pointer', 'span', 'on-hero']) {
    assert.match(stylesCss, new RegExp(`\\.${cls}\\s*\\{`), `styles.css must define .${cls}`);
  }
  // Every width bucket the helper can produce must exist, not only the ones a
  // test view happens to render — otherwise deleting one rule is invisible.
  for (let pct = 0; pct <= 100; pct += 5) {
    assert.match(stylesCss, new RegExp(`\\.w-${pct}\\s*\\{`), `styles.css must define .w-${pct}`);
  }
});

test('T-054: every class the console renders exists in the stylesheet', () => {
  // Static class attributes only (dynamic ones are asserted through rendering
  // below). A class that no rule mentions is almost always a rename that missed
  // a place, which is what this catches.
  const declared = new Set();
  for (const match of stylesCss.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)) {
    declared.add(match[1]);
    if (match[1].includes('-')) declared.add(match[1]);
  }
  // Classes toggled from JS state and defined in the stylesheet under a compound
  // selector, plus semantic hooks that intentionally carry no styling.
  const allowed = new Set(['status', 'dot', 'click']);
  const used = new Set();
  for (const match of appJs.matchAll(/class="([^"$]*?)"/g)) {
    for (const cls of match[1].split(/\s+/).filter(Boolean)) used.add(cls);
  }
  const missing = [...used].filter((cls) => !declared.has(cls) && !allowed.has(cls));
  assert.deepEqual(missing, [], `classes rendered but never styled: ${missing.join(', ')}`);
});

test('T-054: the style policy really is strict (no exemption is re-introduced)', () => {
  // The response policy moved from `server.ts` to `api/http.ts` when the
  // routing layer was split (CODE-001), so scan the whole api directory: the
  // invariant is "exactly one style-src, and it is strict", not "it lives in
  // this file". A second, laxer copy would now fail here too.
  const apiDir = fileURLToPath(new URL('../src/api', import.meta.url));
  const sources = fs.readdirSync(apiDir)
    .filter((entry) => entry.endsWith('.ts'))
    .map((entry) => stripComments(fs.readFileSync(path.join(apiDir, entry), 'utf8')));
  const directives = sources.flatMap((source) => [...source.matchAll(/"style-src ([^"]+)"/g)]);
  assert.equal(directives.length, 1, `exactly one style-src directive must exist, found ${directives.length}`);
  const styleSrc = directives[0];
  assert.ok(styleSrc, 'the style-src directive must exist');
  assert.ok(!styleSrc[1].includes('unsafe-inline'), `style-src must not carry an inline exemption: ${styleSrc[1]}`);
  assert.equal(styleSrc[1], "'self' https://fonts.googleapis.com");
  // And the one remaining hunk of inline-ish styling in the stylesheet — the
  // google font host — must stay the only external style source.
  assert.ok(!/fonts\.gstatic/.test(styleSrc[1]), 'gstatic is a font source, not a style source');
});

test('T-054: the cache-bust version is shared, so old CSS can never pair with new JS', () => {
  const versions = [...indexHtml.matchAll(/\/(?:app\.js|styles\.css)\?v=(\d+)/g)].map((m) => m[1]);
  assert.equal(versions.length, 2, 'both assets must be referenced with a version');
  assert.equal(new Set(versions).size, 1, `app.js and styles.css must share one version, got ${versions.join('/')}`);
  assert.ok(Number(versions[0]) >= 4, 'T-054 changed both files, so the version moved past 3');
});

// ------------------------------------------------------- rendered behaviour

/** Boot the console with data and hand back the rendered HTML. */
function render(hash = '#/') {
  const root = { innerHTML: '' };
  const companies = [{ id: 'acme', name: 'Acme AB' }];
  const json = (body) => ({
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
    blob: async () => new Blob([JSON.stringify(body)]),
  });
  const payload = (url) => {
    if (url.startsWith('/health')) return { apiKeyRequired: false };
    if (url.startsWith('/v1/companies')) return companies;
    if (url.startsWith('/v1/orchestrate')) {
      return {
        company: companies[0],
        completeness: { score: 87, missing: [] },
        aid: { usedSEK: 1250000, capSEK: 2000000, warning: false, note: { sv: 'de minimis', en: 'de minimis' } },
        stats: { grants: 22, openWindows: 18, closingSoon: 3, applications: 1 },
        agents: [],
        next: [],
        briefing: null,
      };
    }
    if (url.startsWith('/v1/match')) {
      return {
        matches: [
          {
            grantId: 'vinnova-test-demo-smf-2026',
            status: 'eligible',
            score: 87,
            phase: 1,
            recommendation: { sv: 'Sök nu', en: 'Apply now' },
            grant: { id: 'vinnova-test-demo-smf-2026', name: { sv: 'Test & Demo', en: 'Test & Demo' }, provider: 'Vinnova' },
            ruleOutcomes: [{ status: 'pass', label: { sv: 'Storlek', en: 'Size' } }],
          },
        ],
        followUpQuestions: [],
        questions: [],
        counts: { eligible: 1, conditional: 0, 'needs-review': 0, ineligible: 0 },
      };
    }
    if (url.startsWith('/v1/stats')) return { grants: 22, openWindows: 18 };
    if (url.startsWith('/v1/grants')) return [];
    if (url.startsWith('/v1/reminders') || url.startsWith('/v1/applications')) return [];
    return {};
  };
  const storage = { getItem: (k) => (k === 'grants.company' ? 'acme' : null), setItem() {}, removeItem() {} };
  const shim = {
    document: { addEventListener() {}, getElementById: () => root, querySelector: () => null, createElement: () => ({ click() {} }), documentElement: {}, title: '' },
    window: { addEventListener() {} },
    location: { hash },
    localStorage: storage,
    sessionStorage: storage,
    FormData: class {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    fetch: async (url) => json(payload(String(url))),
    Blob,
    URL,
  };
  const keys = Object.keys(shim);
  const previous = new Map(keys.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const k of keys) Object.defineProperty(globalThis, k, { value: shim[k], configurable: true, writable: true });
  new Function(appJs)();
  return { root, restore: () => { for (const [k, d] of previous) if (d) Object.defineProperty(globalThis, k, d); } };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 40));

const BUCKETS = /^w-(0|5|10|15|20|25|30|35|40|45|50|55|60|65|70|75|80|85|90|95|100)$/;

function bucketsIn(html) {
  return [...html.matchAll(/<span class="(w-\d+)"><\/span>/g)].map((m) => m[1]);
}

test('T-054: the home view renders the de-minimis bar as a class, not a width', async () => {
  const app = render('#/');
  try {
    await tick();
    await tick();
    const html = app.root.innerHTML;
    assert.ok(html.length > 0, 'the console rendered something');
    assert.ok(!/style=/i.test(html), 'no style attribute may reach the DOM');
    const buckets = bucketsIn(html);
    assert.ok(buckets.length > 0, `expected width-bucket spans, got: ${html.slice(0, 220)}`);
    // 1.25 MSEK of a 2 MSEK cap = 62.5% → nearest bucket is 65%.
    assert.ok(buckets.includes('w-65'), `62.5% must land on w-65, got ${buckets.join(', ')}`);
    for (const bucket of buckets) {
      assert.match(bucket, BUCKETS);
      assert.match(stylesCss, new RegExp(`\\.${bucket}\\s*\\{`), `${bucket} must exist in the stylesheet`);
    }
  } finally {
    app.restore();
  }
});

test('T-054: the match table renders each score as a class the stylesheet defines', async () => {
  const app = render('#/match');
  try {
    await tick();
    await tick();
    const html = app.root.innerHTML;
    assert.ok(!/style=/i.test(html), 'no style attribute may reach the DOM');
    const buckets = bucketsIn(html);
    assert.ok(buckets.includes('w-85'), `a score of 87 must land on w-85, got ${buckets.join(', ')}`);
    for (const bucket of buckets) {
      assert.match(bucket, BUCKETS);
      assert.match(stylesCss, new RegExp(`\\.${bucket}\\s*\\{`), `${bucket} must exist in the stylesheet`);
    }
    // The status pill and rule dots still render (their compound selectors are
    // not plain class rules, which is why the source check allows them).
    assert.match(html, /class="status eligible"/, 'the status pill still renders');
  } finally {
    app.restore();
  }
});
