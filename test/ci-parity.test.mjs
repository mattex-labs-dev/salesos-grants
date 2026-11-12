import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findUnpinnedWorkflowActions } from '../scripts/lint.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');

const workflow = read('.github/workflows/ci.yml');
const localMatrix = read('scripts/ci-local.sh');

/**
 * `scripts/ci-local.sh` exists so a developer can reproduce CI without a runner
 * (BL-014). It duplicates the step list, which means it can silently fall behind
 * `ci.yml` — and it did: the restore-drill and package-boundary steps were added to
 * CI and the local matrix kept running the old sequence, so a local PASS no longer
 * meant what the script claimed.
 *
 * The script's own header says "the two cannot drift silently". That claim is only
 * true if something checks it. This is that check.
 */

/** Each CI step that must have a local equivalent, as a string both files contain. */
const REQUIRED_IN_BOTH = [
  ['install dependencies', 'npm ci'],
  ['dependency audit', 'npm run audit'],
  ['lint', 'npm run lint'],
  ['node-role policy', 'scripts/check_node_roles.py'],
  ['typecheck', 'npm run typecheck'],
  ['build', 'npm run build'],
  ['unit/integration tests', 'npm test'],
  ['python ops & backup tests', 'unittest discover -s test -p'],
  ['coverage gate', 'npm run coverage'],
  ['populated restore drill', 'scripts/ops/restore-drill.cjs'],
  ['CLI smoke (list)', 'lib/cli.js list'],
  ['package boundary', 'scripts/check-package-boundary.mjs'],
  ['handoff pack drift gate', 'scripts/ops/handoff-pack.mjs --check'],
];

test('T-PARITY-1: every CI step has a local equivalent in scripts/ci-local.sh', () => {
  const missing = [];
  for (const [label, needle] of REQUIRED_IN_BOTH) {
    if (!workflow.includes(needle)) missing.push(`${label} missing from ci.yml (${needle})`);
    if (!localMatrix.includes(needle)) missing.push(`${label} missing from ci-local.sh (${needle})`);
  }
  assert.deepEqual(missing, [], `CI/local drift detected:\n  ${missing.join('\n  ')}`);
});

test('T-PARITY-2: the coverage and drill steps stay gated to Node 22 / UTC in both', () => {
  // A drill on every leg would triple runtime for no signal; a drill on no leg is
  // the silent gap this whole file exists to prevent.
  const drillGate = /if:\s*matrix\.node-version == 22 && matrix\.tz == 'UTC'\s*\n\s*run: node scripts\/ops\/restore-drill\.cjs/;
  assert.match(workflow, drillGate, 'ci.yml must gate the restore drill to Node 22 / UTC');

  const localGate = /\[ "\$\{major\}" = "22" \] && \[ "\$\{tz\}" = "UTC" \][\s\S]{0,120}run_step "restore-drill" node scripts\/ops\/restore-drill\.cjs/;
  assert.match(localMatrix, localGate, 'ci-local.sh must gate the restore drill the same way');

  const coverageGate = /\[ "\$\{major\}" = "22" \] && \[ "\$\{tz\}" = "UTC" \][\s\S]{0,120}run_step "coverage" npm run coverage/;
  assert.match(localMatrix, coverageGate, 'ci-local.sh must gate coverage the same way');
});

test('T-PARITY-3: the workflow trigger stays narrowed (no code execution from arbitrary branch pushes)', () => {
  // Regression guard for the supply-chain finding: `on: push:` with no filter ran
  // any branch's code on the self-hosted runner while its isolation was unverified.
  const pushBlock = workflow.slice(workflow.indexOf('on:'), workflow.indexOf('permissions:'));
  assert.match(pushBlock, /push:\s*\n\s*branches: \[main\]/, 'push must be restricted to main');
  assert.match(pushBlock, /tags: \['v\*'\]/, 'release tags must still trigger CI');
  // A `push:` key with no children means "every branch and tag", which is exactly
  // the unrestricted trigger we removed. Distinguish block form (children indented
  // deeper) from null form by looking at the next non-empty line.
  const lines = pushBlock.split('\n');
  const pushIndex = lines.findIndex((line) => /^\s{2}push:\s*$/.test(line));
  assert.notEqual(pushIndex, -1, 'the workflow must declare a push trigger');
  const nextLine = lines.slice(pushIndex + 1).find((line) => line.trim() !== '') ?? '';
  assert.ok(
    nextLine.startsWith('    '),
    'a `push:` key with no children would re-open the unrestricted trigger',
  );
});

test('T-PARITY-4: the local matrix reads its node/tz list from ci.yml rather than duplicating it', () => {
  assert.match(localMatrix, /WORKFLOW=.*ci\.yml/, 'ci-local.sh must point at ci.yml');
  // The values themselves must come from the workflow file, not be hardcoded twice.
  assert.match(localMatrix, /node-version|node-version:/, 'matrix node versions should be extracted from ci.yml');
});

test('T-PARITY-5: no step silently ignores failure', () => {
  // `run_step` returns non-zero on failure and every caller must react. A `|| true`,
  // a dead variable (`job_failed=1`), or a trailing `; ok` in the local matrix would
  // make it report PASS regardless.
  assert.doesNotMatch(localMatrix, /run_step\s+"[^"]+"[^\n]*\|\|\s*true/, 'a step must never be allowed to fail silently');
  assert.doesNotMatch(workflow, /continue-on-error:\s*true/, 'CI steps must not be allow-failure');

  const guardedSteps = [...localMatrix.matchAll(/if ! run_step "([^"]+)"[^\n]*;\s*then([\s\S]*?)\n\s*fi/g)];
  assert.ok(guardedSteps.length >= 8, 'expected guarded run_step blocks in ci-local.sh');
  for (const [, stepName, body] of guardedSteps) {
    assert.match(body, /result="FAIL"/, `run_step "${stepName}" failure handler must set result="FAIL"`);
  }
});

test('T-PARITY-6: every workflow action is pinned to a 40-char commit SHA (CI-002)', () => {
  const wfDir = path.join(ROOT, '.github/workflows');
  const wfFiles = fs.readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f));
  assert.ok(wfFiles.length >= 3);
  for (const file of wfFiles) {
    const unpinned = findUnpinnedWorkflowActions(read(`.github/workflows/${file}`));
    assert.deepEqual(unpinned, [], `unpinned action in ${file}: ${JSON.stringify(unpinned)}`);
  }

  // Prove the detector is non-vacuous against moving tags and branch refs.
  const bad = findUnpinnedWorkflowActions(
    'steps:\n  - uses: actions/checkout@v4\n  - uses: actions/setup-python@a26af69be951a213d495a4c3e4e4022e16d87065 # v5\n  - uses: ./local-action\n',
  );
  assert.deepEqual(bad, [{ line: 2, ref: 'actions/checkout@v4' }]);
});

test('T-PARITY-7: scripts/lint.mjs passes end-to-end on the repository', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts/lint.mjs')], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /lint passed \(\d+ web files, \d+ workflow files/);
});
