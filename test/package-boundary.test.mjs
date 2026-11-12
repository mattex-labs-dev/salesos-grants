import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/check-package-boundary.mjs', import.meta.url));

/**
 * The package boundary is an HD-002 decision: `web/` stays out of the tarball and
 * the private surface (docs, tests, sources, example profiles, audit reports) must
 * never ship. Before this check lived in CI, a leak could reach a published tarball
 * with every other gate green.
 */

function withPackJson(payload, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-boundary-'));
  try {
    const file = path.join(dir, 'pack.json');
    fs.writeFileSync(file, JSON.stringify(payload));
    return run(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const packShape = (files) => [{ name: '@salesos/grants', version: '0.3.0', size: 155050, files: files.map((p) => ({ path: p, size: 1 })) }];

const healthy = [
  'LICENSE',
  'README.md',
  'package.json',
  'lib/index.js',
  'lib/index.d.ts',
  'lib/api/server.js',
  'lib/engine/match.js',
  'data/grants/2026.json',
  'data/grants/dk-2026.json',
  'data/grants/fi-2026.json',
  'data/grants/no-2026.json',
  'lib/types.js',
];

const check = (file) => spawnSync(process.execPath, [script, '--pack-json', file], { encoding: 'utf8' });

test('T-PKG-1: a healthy tarball passes and reports file count', () => {
  withPackJson(packShape(healthy), (file) => {
    const result = check(file);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /PACKAGE_BOUNDARY_PASS files=12/);
  });
});

test('T-PKG-2: every forbidden prefix fails, one at a time', () => {
  const forbidden = ['web/app.js', 'docs/openapi.json', 'test/api.test.mjs', 'src/index.ts', 'data/companies/example-sme.json', 'reports/ecosystem-audit-2026-10-29/README.md'];
  for (const entry of forbidden) {
    withPackJson(packShape([...healthy, entry]), (file) => {
      const result = check(file);
      assert.equal(result.status, 1, `${entry} must fail`);
      assert.match(result.stderr, /PACKAGE_BOUNDARY_FAIL: tarball leaks private paths/);
      assert.ok(result.stderr.includes(entry), `error should name ${entry}`);
    });
  }
});

test('T-PKG-3: a missing entry point fails, so an unbuilt package cannot ship', () => {
  withPackJson(packShape(healthy.filter((p) => p !== 'lib/index.js')), (file) => {
    const result = check(file);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /missing required files: lib\/index\.js/);
  });
  withPackJson(packShape(healthy.filter((p) => p !== 'lib/index.d.ts')), (file) => {
    const result = check(file);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /lib\/index\.d\.ts/);
  });
});

test('T-PKG-4: an almost-empty tarball fails rather than passing vacuously', () => {
  withPackJson(packShape(['package.json', 'lib/index.js', 'lib/index.d.ts']), (file) => {
    const result = check(file);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /suggests a failed build/);
  });
});

test('T-PKG-5: malformed input is a check failure (exit 2), not a silent pass', () => {
  withPackJson({ not: 'an array' }, (file) => {
    const result = check(file);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /unexpected npm pack output shape|did not return JSON/);
  });
});

test('T-PKG-6: an unreadable --pack-json path exits 2', () => {
  const result = spawnSync(process.execPath, [script, '--pack-json', '/nonexistent/pack.json'], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /cannot read/);
});

test('T-PKG-7: unknown options and --help behave predictably', () => {
  const unknown = spawnSync(process.execPath, [script, '--nope'], { encoding: 'utf8' });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /unknown option/);

  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /usage:/);
});

test('T-PKG-8: the real repository tarball is within the boundary and does not rebuild lib/ mid-run', () => {
  // Runs the check the way CI does: no --pack-json, so it invokes npm itself.
  // Must NOT trigger `prepare` (`tsc`), which races parallel `node --test` workers importing `lib/*`.
  const entry = path.join(process.cwd(), 'lib', 'index.js');
  const before = fs.statSync(entry).mtimeMs;
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', cwd: process.cwd() });
  const after = fs.statSync(entry).mtimeMs;
  assert.equal(result.status, 0, result.stderr);
  assert.equal(after, before, 'check-package-boundary must not rewrite lib/index.js via npm prepare');
  assert.match(result.stdout, /PACKAGE_BOUNDARY_PASS files=\d+/);
  assert.doesNotMatch(result.stdout, /files=0/);
});
