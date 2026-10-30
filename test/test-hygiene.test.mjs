/**
 * Hygiene rules for the suite itself.
 *
 * Why this file exists. On 2026-10-30 one job of six on `main` went red and the failure
 * could not be read back: the Actions log is served from a host this environment cannot
 * reach, and the annotation carried only "exit code 1". Reproducing it locally by running
 * six suites at once produced the real name immediately — `T-DRILL-3` — and the cause was
 * not the drill:
 *
 *     const before = fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('grants-restore-drill-')).length;
 *
 * `node --test` runs test *files* in parallel. Several files run `restore-drill`, every run
 * creates `grants-restore-drill-*` in the shared temp root, and the test counted that
 * shared directory before and after — so it measured its neighbours. It failed with
 * `3 !== 1` while the drill had cleaned up perfectly. A flaky assertion over a shared
 * global is worse than no assertion: it trains people to re-run red builds.
 *
 * The rule below is deliberately narrow — it stops the specific shape that bit us (a
 * count or listing of the shared temp root) while leaving every isolated-temp-dir test
 * alone. Prose that names the construct is stripped first, so this file can explain
 * itself without tripping its own check.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TEST_DIR = path.join(ROOT, 'test');

/** Remove comments so documentation about a construct is not mistaken for the construct. */
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

/**
 * Find reads of the shared temp root in a test source.
 *
 * `fs.readdirSync(os.tmpdir())` and friends are the defect; `fs.readdirSync(tmp)` on a
 * directory the test just created with `mkdtempSync` is the fix, and does not match.
 */
export function sharedTempReads(source) {
  const code = stripComments(source);
  const patterns = [
    /readdirSync\(\s*(?:os|nodeOs)?\.?\s*tmpdir\(\)\s*\)/g, // template-literal free on purpose
    /readdirSync\(\s*(?:os|nodeOs)?\.?\s*tmpdir\(\)\s*,/g,
  ];
  const hits = [];
  for (const pattern of patterns) {
    for (const match of code.matchAll(pattern)) hits.push(match[0]);
  }
  return hits;
}

const testFiles = fs
  .readdirSync(TEST_DIR)
  .filter((name) => name.endsWith('.test.mjs'))
  .sort();

// T-HYG-1: the rule that would have caught the 2026-10-30 flake before it reached main.
test('T-HYG-1 no test asserts over the shared temp root', () => {
  assert.ok(testFiles.length > 20, `only ${testFiles.length} test files found — wrong directory`);
  const offenders = [];
  for (const name of testFiles) {
    const hits = sharedTempReads(fs.readFileSync(path.join(TEST_DIR, name), 'utf8'));
    if (hits.length) offenders.push(`${name}: ${hits.join(', ')}`);
  }
  assert.deepEqual(
    offenders,
    [],
    `tests must use their own mkdtempSync directory, not the shared temp root:\n${offenders.join('\n')}`,
  );
});

// T-HYG-2: the detector is not vacuous. A rule that matches nothing passes forever.
//
// The fixtures are assembled from parts on purpose: this file is scanned by T-HYG-1 like
// any other, and a literal sample of the forbidden shape written here would be flagged.
// Building it at run time keeps the rule honest instead of carving out an exemption for
// the file that defines it.
test('T-HYG-2 the detector flags the shape that failed, and only that shape', () => {
  const call = 'tmpdir' + '()';
  const offender = `const n = fs.readdirSync(os.${call}).filter((x) => x.startsWith('grants-'));`;
  assert.equal(sharedTempReads(offender).length, 1, 'the shape that failed must be flagged');

  const withImport = `import os from "node:os";\nconst before = readdirSync(os.${call}).length;`;
  assert.equal(sharedTempReads(withImport).length, 1);

  // The fix: read the directory the test created.
  const fixed = `const tmp = fs.mkdtempSync(path.join(os.${call}, 'drill-tmp-'));\nfs.readdirSync(tmp);`;
  assert.deepEqual(sharedTempReads(fixed), [], 'an isolated directory is not the shared root');

  // Prose about the construct is not the construct.
  const prose = `// never call fs.readdirSync(os.${call}) in a test\n/* nor the root */\nconst ok = 1;`;
  assert.deepEqual(sharedTempReads(prose), [], 'comments may name the forbidden construct');
});
