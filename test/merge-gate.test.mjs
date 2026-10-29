import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expectedCheckNames, evaluateGate, PASS, FAIL, BLOCKED } from '../scripts/ops/merge-gate.mjs';

const WORKFLOW = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

const green = (names, sha = 'a'.repeat(40)) =>
  names.map((name) => ({ name, status: 'completed', conclusion: 'success', head_sha: sha }));

// T-MG-1: the expected names are derived from ci.yml, not hard-coded, so a widened
// matrix widens the gate instead of silently checking a smaller surface.
test('T-MG-1 expected check names come from the real workflow matrix', () => {
  const names = expectedCheckNames(WORKFLOW);
  assert.equal(names.length, 6);
  assert.deepEqual(names, [
    'build-test (20, UTC)',
    'build-test (20, Europe/Stockholm)',
    'build-test (20, Pacific/Auckland)',
    'build-test (22, UTC)',
    'build-test (22, Europe/Stockholm)',
    'build-test (22, Pacific/Auckland)',
  ]);
});

test('T-MG-2 a wider matrix widens the expectation (no hard-coded six)', () => {
  const widened = WORKFLOW.replace('node-version: [20, 22]', 'node-version: [20, 22, 24]');
  assert.equal(expectedCheckNames(widened).length, 9);
});

test('T-MG-3 an include/exclude matrix is refused rather than guessed', () => {
  const withInclude = WORKFLOW.replace(
    /(\n\s+tz: \[UTC, Europe\/Stockholm, Pacific\/Auckland\])/,
    '$1\n        include:\n          - node-version: 22\n',
  );
  assert.throws(() => expectedCheckNames(withInclude), /include\/exclude/);
});

// T-MG-4: the positive case, and the reason this replaces branch protection at all.
test('T-MG-4 all expected checks green is the only PASS', () => {
  const sha = 'b'.repeat(40);
  const result = evaluateGate({ headSha: sha, expectedNames: expectedCheckNames(WORKFLOW), checkRuns: green(expectedCheckNames(WORKFLOW), sha) });
  assert.equal(result.verdict, PASS);
});

// T-MG-5: reconstructs PR #11's history — it was merged 91 seconds after CI went
// red. Replayed against the gate, that merge is refused and the red job is named.
test('T-MG-5 the PR #11 scenario (merged on red CI) is refused and names the job', () => {
  const names = expectedCheckNames(WORKFLOW);
  const runs = green(names);
  const target = runs.findIndex((r) => r.name === 'build-test (22, UTC)');
  runs[target] = { ...runs[target], conclusion: 'failure' };
  const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns: runs });
  assert.equal(result.verdict, FAIL);
  assert.ok(result.reasons.some((r) => r.includes('not green: build-test (22, UTC)')), result.reasons.join('; '));
});

test('T-MG-6 a queued or in-progress job is a FAIL, not a wait', () => {
  const names = expectedCheckNames(WORKFLOW);
  const runs = green(names);
  runs[0] = { ...runs[0], status: 'in_progress', conclusion: null };
  const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns: runs });
  assert.equal(result.verdict, FAIL);
  assert.match(result.reasons.join(' '), /not finished/);
});

test('T-MG-7 a skipped job does not count as green', () => {
  const names = expectedCheckNames(WORKFLOW);
  const runs = green(names);
  runs[1] = { ...runs[1], conclusion: 'skipped' };
  const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns: runs });
  assert.equal(result.verdict, FAIL);
  assert.match(result.reasons.join(' '), /not green/);
});

test('T-MG-8 a missing job is a FAIL and says which one', () => {
  const names = expectedCheckNames(WORKFLOW);
  const runs = green(names).filter((r) => !r.name.includes('Auckland'));
  const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns: runs });
  assert.equal(result.verdict, FAIL);
  assert.equal(result.reasons.filter((r) => r.startsWith('missing check')).length, 2);
});

test('T-MG-9 duplicate rows for one name are refused, not resolved optimistically', () => {
  const names = expectedCheckNames(WORKFLOW);
  const runs = [...green(names), { name: names[0], status: 'completed', conclusion: 'failure', head_sha: 'a'.repeat(40) }];
  const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns: runs });
  assert.equal(result.verdict, FAIL);
  assert.match(result.reasons.join(' '), /duplicate check rows/);
});

test('T-MG-10 an unexpected failing job blocks the merge too', () => {
  const names = expectedCheckNames(WORKFLOW);
  const runs = [...green(names), { name: 'docker-image', status: 'completed', conclusion: 'failure', head_sha: 'a'.repeat(40) }];
  const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns: runs });
  assert.equal(result.verdict, FAIL);
  assert.match(result.reasons.join(' '), /unexpected failing check: docker-image/);
});

// T-MG-11: the central rule of this repo — missing evidence is never a pass.
test('T-MG-11 no evidence is BLOCKED, never PASS', () => {
  const names = expectedCheckNames(WORKFLOW);
  for (const checkRuns of [null, [], undefined]) {
    const result = evaluateGate({ headSha: 'a'.repeat(40), expectedNames: names, checkRuns });
    assert.equal(result.verdict, BLOCKED, `checkRuns=${JSON.stringify(checkRuns)}`);
  }
  assert.equal(evaluateGate({ headSha: null, expectedNames: names, checkRuns: green(names) }).verdict, BLOCKED);
});

// T-MG-12: green results belonging to an older push must not authorise a merge of
// the newer commit — the classic "re-ran locally, looks fine" bypass.
test('T-MG-12 green checks on a different commit are BLOCKED as stale', () => {
  const names = expectedCheckNames(WORKFLOW);
  const result = evaluateGate({
    headSha: 'f'.repeat(40),
    expectedNames: names,
    checkRuns: green(names, 'a'.repeat(40)),
  });
  assert.equal(result.verdict, BLOCKED);
  assert.match(result.reasons.join(' '), /stale|no check runs/);
});

test('T-MG-13 verdict constants are distinct so callers cannot alias FAIL to PASS', () => {
  assert.notEqual(PASS, FAIL);
  assert.notEqual(PASS, BLOCKED);
  assert.notEqual(FAIL, BLOCKED);
});
