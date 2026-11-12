import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  evaluateReadiness,
  readBranchProtection,
  collectHostEvidence,
  collectFacts,
  GATES,
  VERIFIED,
  UNVERIFIED,
  BLOCKED,
} from '../scripts/ops/release-readiness.mjs';
import { OK, ABSENT, PERMISSION, PLAN } from '../scripts/ops/github-probe.mjs';

/**
 * The release gate table (R1–R10) used to be prose: a status line somebody edited by
 * hand. These tests pin the two properties that make the replacement trustworthy —
 * a gate is only VERIFIED when its artifact was actually read, and a gate this
 * environment cannot see is BLOCKED rather than quietly counted as met.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/ops/release-readiness.mjs', import.meta.url));

const sha = 'a'.repeat(40);
const six = [
  'build-test (20, UTC)',
  'build-test (20, Europe/Stockholm)',
  'build-test (20, Pacific/Auckland)',
  'build-test (22, UTC)',
  'build-test (22, Europe/Stockholm)',
  'build-test (22, Pacific/Auckland)',
];
const greenRuns = (names = six) =>
  names.map((name) => ({ name, status: 'completed', conclusion: 'success', head_sha: sha }));

/** Facts for a hypothetical fully-ready release. Individual tests break one thing. */
function readyFacts(overrides = {}) {
  return {
    sha,
    network: true,
    verify: { green: true, detail: 'npm run verify exited 0' },
    ci: { expected: six, checkRuns: greenRuns() },
    branchProtection: { readable: true, required: six },
    image: { digest: 'sha256:abc' },
    drill: { passed: true, detail: 'RESTORE_DRILL_PASS {"companies":3}' },
    alertProof: { host: 'journalctl grants-alert 02:31 delivered backup_failed' },
    escrow: { custodians: ['alice', 'bob'] },
    staging: { host: 'HEL1 synthetic smoke 2026-10-30' },
    rollback: { host: 'redeployed previous digest, /health/ready 200' },
    version: { packageVersion: '0.4.0', changelogHasUnreleased: true, tagMatchesVersion: false },
    ...overrides,
  };
}

const statusOf = (report, id) => report.gates.find((g) => g.id === id)?.status;

// T-RR-1
test('T-RR-1 the gate table is exactly R1..R10, so nothing is silently dropped', () => {
  assert.deepEqual(
    GATES.map((g) => g.id),
    ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10'],
  );
});

test('T-RR-2 all gates verified is the only way to RELEASE_READY', () => {
  const report = evaluateReadiness(readyFacts());
  assert.equal(report.ready, true);
  assert.equal(report.counts[VERIFIED], 10);
});

// T-RR-3: the whole point. Missing evidence must not read as met.
test('T-RR-3 one unverified gate blocks the release even with nine green', () => {
  const report = evaluateReadiness(readyFacts({ drill: { passed: false, reason: 'drill not run' } }));
  assert.equal(report.ready, false);
  assert.equal(statusOf(report, 'R5'), UNVERIFIED);
  assert.match(report.gates.find((g) => g.id === 'R5').evidence, /not run/);
});

test('T-RR-4 BLOCKED is never a pass, and is reported separately from UNVERIFIED', () => {
  const report = evaluateReadiness(readyFacts({ staging: {}, escrow: { custodians: [] } }));
  assert.equal(statusOf(report, 'R8'), BLOCKED);
  assert.equal(statusOf(report, 'R7'), BLOCKED);
  assert.equal(report.ready, false);
  assert.equal(report.counts[BLOCKED], 2);
  assert.equal(report.counts[UNVERIFIED], 0);
});

// T-RR-5: R2 reuses the merge gate rather than re-implementing check parsing.
test('T-RR-5 R2 is BLOCKED without checks and UNVERIFIED when a job is red', () => {
  assert.equal(statusOf(evaluateReadiness(readyFacts({ ci: null })), 'R2'), BLOCKED);

  const red = greenRuns();
  red[3] = { ...red[3], conclusion: 'failure' };
  const report = evaluateReadiness(readyFacts({ ci: { expected: six, checkRuns: red } }));
  assert.equal(statusOf(report, 'R2'), UNVERIFIED);
  assert.match(report.gates.find((g) => g.id === 'R2').evidence, /build-test \(22, UTC\)/);
});

// T-RR-6: five of six required is not "requirements met".
test('T-RR-6 R3 requires all six contexts, not merely some', () => {
  const partial = six.slice(0, 5);
  const report = evaluateReadiness(readyFacts({ branchProtection: { readable: true, required: partial } }));
  assert.equal(statusOf(report, 'R3'), UNVERIFIED);
  assert.match(report.gates.find((g) => g.id === 'R3').evidence, /not required: build-test \(22, Pacific\/Auckland\)/);
});

test('T-RR-7 R3 on this plan reports the 403 honestly instead of pretending', () => {
  const report = evaluateReadiness(readyFacts({ branchProtection: { readable: false, forbidden: true } }));
  assert.equal(statusOf(report, 'R3'), BLOCKED);
  assert.match(report.gates.find((g) => g.id === 'R3').evidence, /403/);
});

// T-RR-8: a version that claims 1.0.0 while gates are open is a release lie.
test('T-RR-8 R10 rejects a premature 1.0.0 and a premature tag', () => {
  const a = evaluateReadiness(
    readyFacts({ version: { packageVersion: '1.0.0', changelogHasUnreleased: true, tagMatchesVersion: false } }),
  );
  assert.equal(statusOf(a, 'R10'), UNVERIFIED);
  assert.match(a.gates.find((g) => g.id === 'R10').evidence, /already claims 1\.0\.0/);

  const b = evaluateReadiness(
    readyFacts({ version: { packageVersion: '0.4.0', changelogHasUnreleased: true, tagMatchesVersion: true } }),
  );
  assert.equal(statusOf(b, 'R10'), UNVERIFIED);
  assert.match(b.gates.find((g) => g.id === 'R10').evidence, /tag v0\.4\.0 exists/);
});

test('T-RR-9 a missing CHANGELOG section is caught', () => {
  const report = evaluateReadiness(
    readyFacts({ version: { packageVersion: '0.4.0', changelogHasUnreleased: false, tagMatchesVersion: false } }),
  );
  assert.match(report.gates.find((g) => g.id === 'R10').evidence, /\[Unreleased\]/);
});

// T-RR-10: an evaluator that throws must not be counted as a pass.
test('T-RR-10 an evaluator exception becomes BLOCKED, never VERIFIED', () => {
  const hostile = {
    ...readyFacts(),
    get version() {
      throw new Error('boom');
    },
  };
  const report = evaluateReadiness(hostile);
  assert.equal(statusOf(report, 'R10'), BLOCKED);
  assert.match(report.gates.find((g) => g.id === 'R10').evidence, /evaluator failed: boom/);
  assert.equal(report.ready, false);
});

test('T-RR-11 hosts gates never pass from local evidence alone', () => {
  const localOnly = readyFacts({ alertProof: {}, escrow: {}, staging: {}, rollback: {} });
  const report = evaluateReadiness(localOnly);
  for (const id of ['R6', 'R7', 'R8', 'R9']) assert.equal(statusOf(report, id), BLOCKED, id);
});

// T-RR-12: the CLI's exit code, because that is what a script reacts to.
test('T-RR-12 the CLI exits 1 (NO-GO) on this repository today, and 2 on a usage error', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--no-network'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 1, 'unexpected: the release gates are not all met');
  assert.match(run.stdout, /RELEASE_NO_GO/);
  assert.match(run.stdout, /BLOCKED\s+R4/);

  const usage = spawnSync(process.execPath, [SCRIPT, '--nonsense'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /RELEASE_READINESS_USAGE/);
});

test('T-RR-13 --json emits exactly one parseable document', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--no-network', '--json'], { cwd: ROOT, encoding: 'utf8' });
  const report = JSON.parse(run.stdout);
  assert.equal(report.gates.length, 10);
  assert.equal(typeof report.ready, 'boolean');
  assert.ok(report.counts.VERIFIED >= 1, 'R10 should be verifiable offline');
});

test('T-RR-14 readBranchProtection parses required contexts and classifies 403 permission vs plan', () => {
  const full = readBranchProtection({
    kind: OK,
    body: { required_status_checks: { contexts: six } },
  });
  assert.equal(statusOf(evaluateReadiness(readyFacts({ branchProtection: full })), 'R3'), VERIFIED);

  const partial = readBranchProtection({
    kind: OK,
    body: { required_status_checks: { contexts: six.slice(0, 5) } },
  });
  assert.equal(statusOf(evaluateReadiness(readyFacts({ branchProtection: partial })), 'R3'), UNVERIFIED);

  const absent = readBranchProtection({ kind: ABSENT, body: null });
  const absentReport = evaluateReadiness(readyFacts({ branchProtection: absent }));
  assert.equal(statusOf(absentReport, 'R3'), UNVERIFIED);
  assert.match(absentReport.gates.find((g) => g.id === 'R3').evidence, /no required status checks/);

  const perm = readBranchProtection({ kind: PERMISSION, body: null });
  const permReport = evaluateReadiness(readyFacts({ branchProtection: perm }));
  assert.equal(statusOf(permReport, 'R3'), BLOCKED);
  assert.match(permReport.gates.find((g) => g.id === 'R3').evidence, /credential lacks Administration/);

  const plan = readBranchProtection({ kind: PLAN, body: null });
  assert.equal(statusOf(evaluateReadiness(readyFacts({ branchProtection: plan })), 'R3'), BLOCKED);
});

test('T-RR-15 collectHostEvidence reads real evidence files for R5–R9 and rejects hollow files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-rr-ev-'));
  try {
    // Hollow / single-custodian files must leave R5–R9 unverified/blocked.
    fs.writeFileSync(path.join(dir, 'host-restore-drill.txt'), 'almost passed\n');
    fs.writeFileSync(path.join(dir, 'host-alert-proof.txt'), 'ALERT {"event":"backup_failed"}\n');
    fs.writeFileSync(path.join(dir, 'escrow-alice.txt'), 'ESCROW_VERIFY_PASS custodian=alice\n');
    const hollowFacts = collectFacts({ sha, network: false, evidenceDir: dir });
    const hollowReport = evaluateReadiness(hollowFacts);
    assert.equal(statusOf(hollowReport, 'R5'), UNVERIFIED);
    for (const id of ['R6', 'R7', 'R8', 'R9']) assert.equal(statusOf(hollowReport, id), BLOCKED, id);

    // Real markers flip R5–R9 to VERIFIED.
    fs.writeFileSync(path.join(dir, 'host-restore-drill.txt'), 'RESTORE_DRILL_PASS {"companies":3}\n');
    fs.writeFileSync(
      path.join(dir, 'host-alert-proof.txt'),
      'ALERT_DELIVERED {"event":"backup_failed","severity":"critical","delivered":true}\n',
    );
    fs.writeFileSync(path.join(dir, 'escrow-bob.txt'), 'ESCROW_VERIFY_PASS custodian=bob\n');
    fs.writeFileSync(path.join(dir, 'host-staging-smoke.txt'), 'STAGING_SMOKE_PASS {"checks":9}\n');
    fs.writeFileSync(path.join(dir, 'host-rollback.txt'), 'ROLLBACK_REHEARSAL_PASS previous-tag->current-tag\n');

    const hostEv = collectHostEvidence(dir);
    assert.equal(hostEv.drill.passed, true);
    const fullFacts = collectFacts({ sha, network: false, evidenceDir: dir });
    const fullReport = evaluateReadiness({
      ...readyFacts(),
      drill: fullFacts.drill,
      alertProof: fullFacts.alertProof,
      escrow: fullFacts.escrow,
      staging: fullFacts.staging,
      rollback: fullFacts.rollback,
    });
    assert.equal(fullReport.ready, true, JSON.stringify(fullReport.gates));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
