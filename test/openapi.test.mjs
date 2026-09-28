/**
 * DOC-002: the OpenAPI document must describe the API that is actually
 * implemented, and must stay that way.
 *
 * A handwritten spec drifts on the first route change, so `docs/openapi.json`
 * is generated from `src/api/routes.ts`. That only helps if the table itself is
 * checked against the dispatcher, so the first tests here parse the route
 * conditions out of `src/api/server.ts` and compare both directions: an
 * implemented route with no entry fails, and an entry with no implementation
 * fails too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROUTES, COMMON_RESPONSES } from '../lib/api/routes.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const serverSource = fs.readFileSync(path.join(ROOT, 'src', 'api', 'server.ts'), 'utf8');
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'openapi.json'), 'utf8'));

/** `p === '/v1/x'` and `p.match(/^\/v1\/x\/([\w-]+)$/)` are the two forms used. */
function implementedRoutes(source) {
  const found = new Set();
  // Literal comparisons, including the `(p === 'a' || p === 'b')` alias form.
  const literalGuard = /if \((?:method === '(\w+)'(?: \|\| method === '(\w+)')?) && \(?([^)]*p === '[^']+'[^)]*)\)/g;
  for (const [, method, altMethod, condition] of source.matchAll(literalGuard)) {
    for (const [, pathname] of condition.matchAll(/p === '([^']+)'/g)) {
      for (const m of [method, altMethod].filter(Boolean)) found.add(`${m} ${pathname}`);
    }
  }
  // Parameterised routes: a `const xMatch = p.match(...)` binding, then guards
  // that use it. The capture groups become {param} placeholders in order.
  const matchers = new Map();
  for (const [, name, pattern] of source.matchAll(/const (\w+Match) = p\.match\(\/\^(.*?)\$\/\)/g)) {
    matchers.set(name, pattern.replace(/\\\//g, '/').replace(/\(\[\\w-\]\+\)/g, '{param}'));
  }
  const matchGuard = /if \((?:\(?method === '(\w+)'(?: \|\| method === '(\w+)')?\)?) && (\w+Match)\)/g;
  for (const [, method, altMethod, name] of source.matchAll(matchGuard)) {
    const template = matchers.get(name);
    if (!template) continue;
    for (const m of [method, altMethod].filter(Boolean)) found.add(`${m} ${template}`);
  }
  return found;
}

/** Path parameter names differ between table and regex; compare positionally. */
const generalise = (key) => key.replace(/\{[^}]+\}/g, '{param}');

test('the route extractor finds the dispatcher conditions it is supposed to find', () => {
  const found = implementedRoutes(serverSource);
  // Guard against a silently empty extraction making the two tests below pass.
  assert.ok(found.size >= 30, `expected the dispatcher to expose many routes, found ${found.size}`);
  assert.ok(found.has('GET /v1/grants'), 'a literal route is recognised');
  assert.ok(found.has('GET /v1/grants/{param}'), 'a parameterised route is recognised');
  assert.ok(found.has('PUT /v1/companies/{param}'), 'the two-method guard form is recognised');
  assert.ok(found.has('GET /v1/calendar.ics'), 'an alias inside a single guard is recognised');
});

test('every implemented route is described in the route table', () => {
  const described = new Set(ROUTES.map((r) => generalise(`${r.method} ${r.path}`)));
  const missing = [...implementedRoutes(serverSource)].filter((key) => !described.has(key)).sort();
  assert.deepEqual(missing, [], 'add these routes to src/api/routes.ts, then run npm run openapi');
});

test('every described route is actually implemented', () => {
  const implemented = implementedRoutes(serverSource);
  const stale = ROUTES
    .map((r) => generalise(`${r.method} ${r.path}`))
    .filter((key) => !implemented.has(key))
    .sort();
  assert.deepEqual(stale, [], 'these routes are documented but no longer served');
});

test('docs/openapi.json is regenerated from the table, not edited by hand', () => {
  // Same check the `openapi:check` script runs; failing here is the signal to
  // run `npm run openapi` and commit the result.
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'openapi.mjs'), '--check'], { cwd: ROOT, stdio: 'pipe' });
});

test('operation ids are unique and stable enough to generate clients from', () => {
  const ids = ROUTES.map((r) => r.operationId);
  assert.equal(new Set(ids).size, ids.length, 'duplicate operationId');
  for (const id of ids) assert.match(id, /^[a-z][A-Za-z0-9]*$/, `${id} is not a usable client method name`);
});

test('the spec marks the open probes as unauthenticated and everything on /v1 as key-protected', () => {
  for (const [pathname, operations] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(operations)) {
      const expected = pathname.startsWith('/v1') ? [{ apiKey: [] }] : [];
      assert.deepEqual(op.security, expected, `${method.toUpperCase()} ${pathname} has the wrong security`);
    }
  }
  assert.equal(spec.components.securitySchemes.apiKey.name, 'x-api-key');
});

test('every operation documents the transport-level failures a client must handle', () => {
  const common = COMMON_RESPONSES.map((r) => String(r.status));
  for (const [pathname, operations] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(operations)) {
      for (const status of common) {
        assert.ok(op.responses[status], `${method.toUpperCase()} ${pathname} does not document ${status}`);
      }
      assert.ok(Object.keys(op.responses).some((s) => s.startsWith('2')), `${method.toUpperCase()} ${pathname} has no success response`);
    }
  }
});

test('a route-specific status description wins over the generic one', () => {
  const notFound = spec.paths['/v1/grants/{grantId}'].get.responses['404'];
  assert.match(notFound.description, /Grant not found/);
  // 429 has no route-specific text, so the common one is used.
  assert.match(spec.paths['/v1/grants/{grantId}'].get.responses['429'].description, /Rate limit/);
});

test('path parameters declared in a path are declared in its operations', () => {
  for (const [pathname, operations] of Object.entries(spec.paths)) {
    const names = [...pathname.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
    for (const [method, op] of Object.entries(operations)) {
      for (const name of names) {
        const declared = (op.parameters ?? []).find((param) => param.in === 'path' && param.name === name);
        assert.ok(declared, `${method.toUpperCase()} ${pathname} does not declare path parameter ${name}`);
        assert.equal(declared.required, true);
      }
    }
  }
});

test('non-JSON responses are described with their real content type', () => {
  assert.ok(spec.paths['/v1/calendar.ics'].get.responses['200'].content['text/calendar']);
  assert.ok(spec.paths['/v1/report'].get.responses['200'].content['text/markdown']);
});
