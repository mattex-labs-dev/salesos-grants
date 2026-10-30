import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { classifyFailure, probeApi, OK, PERMISSION, PLAN, ABSENT, ERROR } from '../scripts/ops/github-probe.mjs';
import { evaluateBlockers, SOLVED, OPEN, UNKNOWN, HOST_EVIDENCE } from '../scripts/ops/blocker-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/ops/blocker-status.mjs', import.meta.url));

/**
 * These tests exist because a bare 403 already produced one wrong blocker entry in
 * this repository. The important assertions are therefore about *classification*:
 * the same status code can mean "buy a plan" or "grant a permission", and getting
 * that wrong sends the next person to the wrong fix.
 */

const contexts = ['build-test (20, UTC)', 'build-test (22, UTC)'];

// ------------------------------------------------------------- classification ---

test('T-BP-1 the two real 403 messages from this repository classify differently', () => {
  const protection = classifyFailure(
    '{"message":"Resource not accessible by integration","status":"403"}',
  );
  assert.equal(protection.kind, PERMISSION);
  assert.match(protection.cause, /credential lacks this permission/);

  const rulesets = classifyFailure('gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)');
  assert.equal(rulesets.kind, PLAN);
  assert.match(rulesets.cause, /paid plan/);
});

test('T-BP-2 an empty or unrecognised failure is ERROR, never OK', () => {
  assert.equal(classifyFailure('').kind, ERROR);
  assert.equal(classifyFailure('   ').kind, ERROR);
  assert.equal(classifyFailure('something entirely new').kind, ERROR);
  assert.equal(classifyFailure(undefined).kind, ERROR);
});

test('T-BP-3 not-found and bad-credentials are distinguished', () => {
  assert.equal(classifyFailure('Not Found (HTTP 404)').kind, ABSENT);
  assert.equal(classifyFailure('Bad credentials (HTTP 401)').kind, PERMISSION);
});

// T-BP-4: a probe that throws must become a classified result, because a thrown
// probe would read as "no evidence" at best and as a pass at worst.
test('T-BP-4 probeApi never throws and carries the first line of the real error', () => {
  const failed = probeApi('x', () => {
    const error = new Error('boom');
    error.stderr = '{"message":"Upgrade to GitHub Pro or make this repository public to enable this feature."}';
    throw error;
  });
  assert.equal(failed.kind, PLAN);
  assert.match(failed.raw, /Upgrade to GitHub Pro/);

  const ok = probeApi('x', () => ({ hello: 'world' }));
  assert.equal(ok.kind, OK);
  assert.deepEqual(ok.body, { hello: 'world' });
});

// ------------------------------------------------------------- BL-003 reasoning ---

const fact = (kind, body = null) => ({ kind, body, cause: 'x' });

test('T-BS-1 BL-003 records the permission cause, not a plan excuse', () => {
  const { results } = evaluateBlockers({
    probes: { protection: fact(PERMISSION), rulesets: fact(PLAN), image: fact(OK, []) },
    contexts,
    evidence: () => null,
  });
  const bl003 = results.find((r) => r.id === 'BL-003');
  assert.equal(bl003.state, OPEN);
  assert.match(bl003.evidence, /NOT plan-limited/);
  assert.match(bl003.next, /branches\/main\/protection/);
});

test('T-BS-2 BL-003 is SOLVED only when every context is actually required', () => {
  const all = evaluateBlockers({
    probes: {
      protection: fact(OK, { required_status_checks: { contexts } }),
      rulesets: fact(PLAN),
      image: fact(OK, []),
    },
    contexts,
    evidence: () => null,
  }).results.find((r) => r.id === 'BL-003');
  assert.equal(all.state, SOLVED);
  assert.equal(all.next, null);

  const partial = evaluateBlockers({
    probes: {
      protection: fact(OK, { required_status_checks: { contexts: [contexts[0]] } }),
      rulesets: fact(PLAN),
      image: fact(OK, []),
    },
    contexts,
    evidence: () => null,
  }).results.find((r) => r.id === 'BL-003');
  assert.equal(partial.state, OPEN);
  assert.match(partial.evidence, /not required: build-test \(22, UTC\)/);
});

test('T-BS-3 no protection at all is a clean OPEN, not UNKNOWN', () => {
  const bl003 = evaluateBlockers({
    probes: { protection: fact(ABSENT), rulesets: fact(PLAN), image: fact(OK, []) },
    contexts,
    evidence: () => null,
  }).results.find((r) => r.id === 'BL-003');
  assert.equal(bl003.state, OPEN);
  assert.match(bl003.evidence, /no branch protection configured/);
});

// ------------------------------------------------------------- the other two ---

test('T-BS-4 BL-019 is SOLVED only by a successful image run', () => {
  const failed = evaluateBlockers({
    probes: { protection: fact(PLAN), rulesets: fact(PLAN), image: fact(OK, [{ conclusion: 'failure', databaseId: 1, headSha: 'a'.repeat(40) }]) },
    contexts,
    evidence: () => null,
  }).results.find((r) => r.id === 'BL-019');
  assert.equal(failed.state, OPEN);

  const built = evaluateBlockers({
    probes: { protection: fact(PLAN), rulesets: fact(PLAN), image: fact(OK, [{ conclusion: 'success', databaseId: 42, headSha: 'a'.repeat(40) }]) },
    contexts,
    evidence: () => null,
  }).results.find((r) => r.id === 'BL-019');
  assert.equal(built.state, SOLVED);
  assert.match(built.evidence, /run 42/);
});

test('T-BS-5 listing runners does not solve runner isolation', () => {
  const bl014 = evaluateBlockers({
    probes: { protection: fact(PLAN), rulesets: fact(PLAN), runners: fact(OK, { runners: [{ name: 'r1' }] }), image: fact(OK, []) },
    contexts,
    evidence: () => null,
  }).results.find((r) => r.id === 'BL-014');
  assert.equal(bl014.state, OPEN, 'a listed runner is not a verified isolated runner');
  assert.match(bl014.evidence, /not an API field/);
});

// ------------------------------------------------------------- BL-020 evidence ---

/** Evidence reader backed by an in-memory map, so the contract is testable. */
const evidenceFrom = (files) => (name) => files[name] ?? null;

const fullEvidence = {
  'host-restore-drill.txt': 'DRILL_PASS ...\nRESTORE_DRILL_PASS {"companies":3}\n',
  'host-alert-proof.txt': '{"event":"backup_failed","delivered":true}\n',
  'host-staging-smoke.txt': 'STAGING_SMOKE_PASS hel1 synthetic\n',
  // The names the writer actually produces: close-blockers-remote.mjs names each file
  // after the `--custodian name=path` the operator passed.
  'escrow-alice.txt': 'ESCROW_VERIFY_PASS custodian=alice archive=x\n',
  'escrow-bob.txt': 'ESCROW_VERIFY_PASS custodian=bob archive=x\n',
};

const bl020 = (files) =>
  evaluateBlockers({
    probes: { protection: fact(PLAN), rulesets: fact(PLAN), image: fact(OK, []) },
    contexts,
    evidence: evidenceFrom(files),
    listEvidence: () => Object.keys(files),
  }).results.find((r) => r.id === 'BL-020');

test('T-BS-6 BL-020 is SOLVED only with every host artifact and two escrow ceremonies', () => {
  assert.equal(bl020(fullEvidence).state, SOLVED);

  const oneCustodian = { ...fullEvidence };
  delete oneCustodian['escrow-bob.txt'];
  assert.equal(bl020(oneCustodian).state, OPEN, 'one custodian is not escrow with two custodians');

  const noDrill = { ...fullEvidence };
  delete noDrill['host-restore-drill.txt'];
  const report = bl020(noDrill);
  assert.equal(report.state, OPEN);
  assert.match(report.evidence, /host-restore-drill\.txt/);
});

// T-BS-7: the markers are the point — a file that exists but does not contain the
// expected line is not evidence, and an empty file must not count.
test('T-BS-7 a file without its marker is not evidence', () => {
  const hollow = { ...fullEvidence, 'host-restore-drill.txt': 'we ran the drill, it was fine\n' };
  assert.equal(bl020(hollow).state, OPEN);

  const empty = { ...fullEvidence, 'escrow-alice.txt': '' };
  assert.equal(bl020(empty).state, OPEN);
});

test('T-BS-8 the evidence contract names a producing command for every host artifact', () => {
  for (const item of HOST_EVIDENCE) {
    assert.ok(item.file && item.marker && item.producedBy, `incomplete contract entry: ${JSON.stringify(item)}`);
    assert.match(String(item.marker), /^\/|\//, `${item.file} has no marker pattern`);
  }
  assert.ok(HOST_EVIDENCE.length >= 3, 'the contract lost an artifact');
});

// T-BS-8b: the escrow filenames are discovered, not fixed. The pack tells the operator
// to run `--custodian alice=... --custodian bob=...`, and the writer names the files
// after those names; a hardcoded `custodian-a/b` pair demanded files no command writes.
test('T-BS-8b any custodian name satisfies the contract as long as two exist', () => {
  const named = {
    ...fullEvidence,
    'escrow-karin.txt': 'ESCROW_VERIFY_PASS custodian=karin archive=y\n',
    'escrow-oskar.txt': 'ESCROW_VERIFY_PASS custodian=oskar archive=y\n',
  };
  delete named['escrow-alice.txt'];
  delete named['escrow-bob.txt'];
  const report = bl020(named);
  assert.equal(report.state, SOLVED, 'discovered names must close the blocker');
  assert.match(report.evidence, /karin, oskar/, 'the report must name the custodians it accepted');
});

// T-BS-8c: a file that argues with itself is not a ceremony.
test('T-BS-8c a filename that disagrees with its own marker is rejected by name', () => {
  const mismatched = {
    ...fullEvidence,
    'escrow-mallory.txt': 'ESCROW_VERIFY_PASS custodian=alice archive=x\n',
  };
  delete mismatched['escrow-alice.txt'];
  const report = bl020(mismatched);
  assert.equal(report.state, OPEN);
  assert.match(report.evidence, /escrow-mallory\.txt/, 'the offending file must be named');
  assert.match(report.evidence, /verifies custodian "alice", but the filename says "mallory"/);
});

// T-BS-8d: one transcript copied under a second name is still one custodian — the
// "two custodians" requirement is the whole point of the artifact.
test('T-BS-8d one transcript copied to two filenames counts once', () => {
  const copied = {
    ...fullEvidence,
    'escrow-alice-copy.txt': 'ESCROW_VERIFY_PASS custodian=alice archive=x\n',
  };
  delete copied['escrow-bob.txt'];
  const report = bl020(copied);
  assert.equal(report.state, OPEN, 'a copy of alice is not a second custodian');
  assert.match(report.evidence, /escrow-alice-copy\.txt/);
});

// T-BS-8e: the directory holds prose (this README) and unrelated artifacts; discovery
// must ignore them rather than crash or count them.
test('T-BS-8e unrelated files in the evidence directory are ignored', () => {
  const noisy = { ...fullEvidence, 'README.md': '| escrow-rest.txt | ESCROW_VERIFY_PASS custodian=red |\n' };
  assert.equal(bl020(noisy).state, SOLVED);
  const onlyProse = { 'README.md': noisy['README.md'] };
  const report = bl020(onlyProse);
  assert.equal(report.state, OPEN);
  assert.doesNotMatch(report.evidence, /escrow-rest\.txt/);
});

// ------------------------------------------------------------- UNKNOWN and CLI ---

// T-BS-9: the rule that has held all cycle — we could not check is not solved.
test('T-BS-9 offline probes are UNKNOWN, and UNKNOWN is never SOLVED', () => {
  const report = evaluateBlockers({ probes: {}, contexts, evidence: evidenceFrom(fullEvidence), offline: true });
  const states = report.results.map((r) => r.state);
  assert.ok(states.includes(UNKNOWN));
  assert.equal(report.solved, false);
  assert.ok(!report.results.some((r) => r.state === SOLVED && r.id !== 'BL-020'));
});

test('T-BS-10 the CLI exits 1 while blockers remain and 2 on a usage error', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--offline'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /BLOCKERS_REMAIN/);

  const usage = spawnSync(process.execPath, [SCRIPT, '--nonsense'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /BLOCKER_STATUS_USAGE/);
});

test('T-BS-11 --json is one parseable document with a state per blocker', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--offline', '--json'], { cwd: ROOT, encoding: 'utf8' });
  const report = JSON.parse(run.stdout);
  assert.equal(report.results.length, 4);
  for (const item of report.results) {
    assert.ok([SOLVED, OPEN, UNKNOWN].includes(item.state), `bad state ${item.state}`);
    assert.ok(item.evidence, `${item.id} has no evidence text`);
  }
  // The offline run must never claim a host-dependent blocker is solved.
  for (const id of ['BL-003', 'BL-014', 'BL-019', 'BL-020']) {
    const item = report.results.find((r) => r.id === id);
    assert.notEqual(item.state, SOLVED, `${id} reported solved while offline`);
  }
});

// T-BS-12: the evidence directory must exist and must not be able to hide secrets.
test('T-BS-12 docs/evidence exists, is documented, and is scanned by the credential lint', () => {
  const dir = path.join(ROOT, 'docs/evidence');
  assert.ok(fs.existsSync(dir), 'docs/evidence is missing');
  assert.ok(fs.existsSync(path.join(dir, 'README.md')), 'docs/evidence/README.md is missing');

  const lint = fs.readFileSync(path.join(ROOT, 'scripts/lint.mjs'), 'utf8');
  assert.ok(lint.includes('docs') || lint.includes('.md'), 'credential lint does not obviously cover markdown evidence');
});

// --------------------------------------------------- runner isolation (BL-014) ---

const RUNNER_PASS = `PASS  R-01 runner is not root — user grants-runner
RUNNER_ISOLATION_PASS {"user":"grants-runner","groups":"grants-runner","home":"/home/grants-runner","listeningPorts":[22],"forbidden":[5432]}`;

const bl014 = (files) =>
  evaluateBlockers({
    probes: { protection: fact(PLAN), rulesets: fact(PLAN), image: fact(OK, []) },
    contexts,
    evidence: evidenceFrom(files),
  }).results.find((r) => r.id === 'BL-014');

// T-BS-13: this closes the loop the doc left open — before this, the operator was
// told to record a file that nothing read, so the work could never close anything.
test('T-BS-13 a recorded runner-isolation pass closes BL-014, and names the facts', () => {
  const solved = bl014({ 'host-runner-isolation.txt': RUNNER_PASS });
  assert.equal(solved.state, SOLVED);
  assert.match(solved.evidence, /grants-runner/);
  assert.equal(solved.next, null);
});

test('T-BS-14 without evidence BL-014 stays open and prints the producing command', () => {
  const open = bl014({});
  assert.equal(open.state, OPEN);
  assert.match(open.next, /runner-isolation-check\.cjs/);
});

// T-BS-15: a marker with no facts behind it is not evidence of anything.
test('T-BS-15 a pass marker without parseable facts does not close BL-014', () => {
  const hollow = bl014({ 'host-runner-isolation.txt': 'RUNNER_ISOLATION_PASS not-json\n' });
  assert.equal(hollow.state, OPEN);
  assert.match(hollow.evidence, /no parseable facts/);
});
