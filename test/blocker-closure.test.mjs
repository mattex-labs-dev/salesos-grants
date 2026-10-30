import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runSmoke } from '../scripts/ops/staging-smoke.mjs';
import {
  parseCustodians,
  remoteSteps,
  runCeremony,
  readCustodian,
  writeEvidence,
  MARKERS,
} from '../scripts/ops/close-blockers-remote.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/ops/close-blockers-remote.mjs', import.meta.url));

/**
 * The closure tooling is the part that will run unattended, on a host, at a time when
 * nobody is watching. So the tests are about refusal: it must not write an evidence
 * file it did not earn, must not continue past a failed step, and must not turn a
 * transcript for the wrong custodian into proof that two people hold the key.
 */

const baseOptions = (over = {}) => ({
  host: 'deploy@hel1-01',
  appDir: '/opt/salesos-grants',
  envFile: '/etc/salesos-grants/backup.env',
  custodians: [
    { name: 'alice', file: '/tmp/a.txt' },
    { name: 'bob', file: '/tmp/b.txt' },
  ],
  install: false,
  ...over,
});

const okOutput = {
  preflight: 'PASS P-01 ...\nHOST_PREFLIGHT_PASS 18 checks',
  backup: 'success',
  'archive-verify': 'VERIFY_REMOTE_PASS {"files":1,"records":3}',
  drill: 'DRILL_PASS 15 checks\nRESTORE_DRILL_PASS {"companies":3}',
  'induced-failure': 'ALERT {"event":"backup_failed","severity":"critical"}',
  'staging-smoke': 'STAGING_SMOKE_PASS {"checks":9}',
};

/** A transport that answers each command with the canned output that matches it. */
const goodRun = (calls = []) => (command, meta = {}) => {
  calls.push({ command, meta });
  const key = Object.keys(okOutput).find((id) => command.includes(id === 'archive-verify' ? 'verify-remote' : id));
  const map = {
    'host-preflight': okOutput.preflight,
    'systemctl start': okOutput.backup,
    'verify-remote': okOutput['archive-verify'],
    'restore-drill': okOutput.drill,
    'backup-run': okOutput['induced-failure'],
    'staging-smoke': okOutput['staging-smoke'],
  };
  const match = Object.keys(map).find((needle) => command.includes(needle));
  const stdout = match ? map[match] : '';
  // The induced-failure step is expected to exit non-zero.
  const status = command.includes('backup-run') ? 1 : 0;
  return { status, stdout, stderr: stdout.startsWith('ALERT') ? stdout : '' };
};

// ------------------------------------------------------------- argument safety ---

test('T-CL-1 custodians must be name=path, distinct, and identifier-shaped', () => {
  assert.deepEqual(parseCustodians(['alice=/tmp/a', 'bob=/tmp/b']), [
    { name: 'alice', file: '/tmp/a' },
    { name: 'bob', file: '/tmp/b' },
  ]);
  assert.throws(() => parseCustodians(['alice']), /name=path/);
  assert.throws(() => parseCustodians(['=x']), /name=path/);
  assert.throws(() => parseCustodians(['alice=/a', 'alice=/b']), /distinct/);
  assert.throws(() => parseCustodians(['al ice=/a']), /identifier/);
});

test('T-CL-2 the CLI refuses to run without a host or without two custodians', () => {
  const noHost = spawnSync(process.execPath, [SCRIPT, '--custodian', 'a=/x', '--custodian', 'b=/y'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(noHost.status, 2);
  assert.match(noHost.stderr, /--host is required/);

  const oneCustodian = spawnSync(process.execPath, [SCRIPT, '--host', 'deploy@hel1-01', '--custodian', 'a=/x'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(oneCustodian.status, 2);
  assert.match(oneCustodian.stderr, /two --custodian/);
});

// T-CL-3: the induced failure must never use the real key. Deleting the real key to
// prove alerting works would trade a recovery capability for a test result.
test('T-CL-3 the induced-failure step points at an absent key, never the real one', () => {
  const steps = remoteSteps(baseOptions());
  const induced = steps.find((s) => s.id === 'induced-failure');
  assert.ok(induced, 'the induced-failure step disappeared');
  assert.match(induced.command, /--key-file \/nonexistent\//);
  assert.ok(!/\$GRANTS_KEY_FILE/.test(induced.command), 'the induced failure must not touch the real key');
  assert.equal(induced.expectFailure, true, 'the step must expect a non-zero exit, not tolerate one');
});

test('T-CL-4 every remote step sources the same environment file the units use', () => {
  const steps = remoteSteps(baseOptions());
  const envSteps = steps.filter((s) => s.command.includes('. /etc/salesos-grants/backup.env'));
  assert.ok(envSteps.length >= 2, 'steps that need paths must source backup.env');
  for (const step of steps) {
    assert.ok(step.command.length > 0);
    assert.ok(!/\$\{GRANTS_[A-Z_]+:-/.test(step.command), `${step.id}: POSIX default-expansion is not portable in this context`);
  }
});

test('T-CL-5 install is opt-in and reported as skipped, not passed', () => {
  const steps = runCeremony(baseOptions({ install: false }), goodRun());
  const install = steps.find((s) => s.id === 'install');
  assert.equal(install.status, 'skipped');
  assert.match(install.detail, /--install/);
});

// ------------------------------------------------------------- refusal to lie ---

test('T-CL-6 a failing step stops the ceremony and names itself', () => {
  const steps = runCeremony(baseOptions(), () => ({ status: 1, stdout: '', stderr: 'BACKUP_FAIL: no key' }));
  assert.equal(steps[0].status, 'failed');
  assert.match(steps[0].detail, /BACKUP_FAIL/);
  assert.equal(steps.length, 1, 'the ceremony continued past a failure');
});

// T-CL-7: the subtle one. A step that exits 0 but prints nothing it promised is a
// failure — otherwise "the command ran" becomes "the drill passed".
test('T-CL-7 a zero exit without its marker is a failure, not a pass', () => {
  const steps = runCeremony(baseOptions(), (command) => {
    if (command.includes('restore-drill')) return { status: 0, stdout: 'nothing to report', stderr: '' };
    const map = {
      'host-preflight': okOutput.preflight,
      'systemctl start': okOutput.backup,
      'verify-remote': okOutput['archive-verify'],
    };
    const needle = Object.keys(map).find((n) => command.includes(n));
    return { status: 0, stdout: needle ? map[needle] : '', stderr: '' };
  });
  const drillIndex = steps.findIndex((s) => s.id === 'drill');
  assert.ok(drillIndex >= 0, `drill never ran: ${JSON.stringify(steps)}`);
  assert.equal(steps[drillIndex].status, 'failed');
  assert.match(steps[drillIndex].detail, /marker absent/);
  assert.equal(steps.length, drillIndex + 1, 'steps after a missing marker still ran');
});

test('T-CL-8 the induced failure must actually fail; a successful backup is not a proof of alerting', () => {
  const steps = runCeremony(baseOptions(), (command) => {
    const map = {
      'host-preflight': okOutput.preflight,
      'systemctl start': okOutput.backup,
      'verify-remote': okOutput['archive-verify'],
      'restore-drill': okOutput.drill,
    };
    const needle = Object.keys(map).find((n) => command.includes(n));
    // The induced-failure step exits 0 (the backup "worked") — which must be a failure.
    if (command.includes('backup-run')) return { status: 0, stdout: 'BACKUP_PASS', stderr: '' };
    return { status: 0, stdout: needle ? map[needle] : '', stderr: '' };
  });
  const induced = steps.find((s) => s.id === 'induced-failure');
  assert.ok(induced, `the induced-failure step never ran: ${JSON.stringify(steps)}`);
  assert.equal(induced.status, 'failed');
  assert.match(induced.detail, /expected a non-zero exit/);
});

// ------------------------------------------------------------- evidence files ---

function withEvidenceDir(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-evidence-'));
  try {
    return run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('T-CL-9 a full run writes exactly the four evidence files, and nothing else', () => {
  withEvidenceDir((dir) => {
    const steps = runCeremony(baseOptions(), goodRun());
    const outputs = Object.fromEntries(
      steps.map((s) => [s.id, s.detail]),
    );
    // The writer reads `outputs`, which in the real run are full captured outputs.
    const full = { ...outputs, 'archive-verify': okOutput['archive-verify'], drill: okOutput.drill, 'induced-failure': okOutput['induced-failure'], 'staging-smoke': okOutput['staging-smoke'] };
    const custodianDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-cust-'));
    fs.writeFileSync(path.join(custodianDir, 'a.txt'), 'ESCROW_VERIFY_PASS custodian=alice archive=x\n');
    fs.writeFileSync(path.join(custodianDir, 'b.txt'), 'ESCROW_VERIFY_PASS custodian=bob archive=x\n');
    const written = writeEvidence({
      steps,
      custodians: [
        { name: 'alice', file: path.join(custodianDir, 'a.txt') },
        { name: 'bob', file: path.join(custodianDir, 'b.txt') },
      ],
      outputs: full,
      dir,
    });
    fs.rmSync(custodianDir, { recursive: true, force: true });
    assert.deepEqual(written.sort(), [
      'escrow-alice.txt',
      'escrow-bob.txt',
      'host-alert-proof.txt',
      'host-restore-drill.txt',
    ]);
    const drill = fs.readFileSync(path.join(dir, 'host-restore-drill.txt'), 'utf8');
    assert.match(drill, MARKERS.drill);
    assert.match(drill, MARKERS.verify, 'the real-archive verification must be in the same artifact');
    assert.equal(fs.statSync(path.join(dir, 'host-alert-proof.txt')).mode & 0o777, 0o600);
  });
});

// T-CL-10: no failed step may leave an evidence file behind for a later run to trust.
test('T-CL-10 a failed drill writes no drill evidence', () => {
  withEvidenceDir((dir) => {
    const steps = runCeremony(baseOptions(), (command) => ({
      status: command.includes('restore-drill') ? 1 : 0,
      stdout: command.includes('verify-remote') ? okOutput['archive-verify'] : 'ok',
      stderr: '',
    }));
    const written = writeEvidence({ steps, custodians: [], outputs: {}, dir });
    assert.deepEqual(written, []);
  });
});

// T-CL-11: the ceremony is only as good as the identity check on the transcript.
test('T-CL-11 a transcript for the wrong custodian is refused with the mismatch named', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-cust-'));
  try {
    const file = path.join(dir, 'a.txt');
    fs.writeFileSync(file, 'ESCROW_VERIFY_PASS custodian=mallory archive=x\n');
    const wrongName = readCustodian({ name: 'alice', file });
    assert.equal(wrongName.ok, false);
    assert.match(wrongName.detail, /verifies custodian "mallory", not "alice"/);

    const noMarker = path.join(dir, 'b.txt');
    fs.writeFileSync(noMarker, 'we did the ceremony, it went fine\n');
    const hollow = readCustodian({ name: 'bob', file: noMarker });
    assert.equal(hollow.ok, false);
    assert.match(hollow.detail, /no ESCROW_VERIFY_PASS/);

    const missing = readCustodian({ name: 'bob', file: path.join(dir, 'absent.txt') });
    assert.equal(missing.ok, false);
    assert.match(missing.detail, /cannot read/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-CL-12 the same transcript cannot satisfy two custodians', () => {
  withEvidenceDir((dir) => {
    const shared = path.join(dir, 'shared.txt');
    fs.writeFileSync(shared, 'ESCROW_VERIFY_PASS custodian=alice archive=x\n');
    const steps = runCeremony(baseOptions(), goodRun());
    const written = writeEvidence({
      steps,
      custodians: [
        { name: 'alice', file: shared },
        { name: 'bob', file: shared },
      ],
      outputs: { 'archive-verify': okOutput['archive-verify'], drill: okOutput.drill, 'induced-failure': okOutput['induced-failure'] },
      dir: path.join(dir, 'evidence'),
    });
    assert.deepEqual(written.filter((f) => f.startsWith('escrow-')), ['escrow-alice.txt']);
  });
});

// ------------------------------------------------------------- dry run + smoke ---

test('T-CL-13 a dry run executes nothing and writes nothing', () => {
  const run = spawnSync(
    process.execPath,
    [SCRIPT, '--host', 'deploy@hel1-01', '--custodian', 'alice=/nonexistent-a', '--custodian', 'bob=/nonexistent-b'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /CLOSE_BLOCKERS_DRYRUN/);
  assert.match(run.stdout, /\[dry-run\]|plan/);
  assert.ok(!run.stdout.includes('wrote docs/evidence'), 'a dry run wrote evidence');
});

// T-SMOKE-1: the smoke tool must be able to say no. These assert the pure checks with
// a stub transport, because the marker is what `npm run blockers` trusts.
test('T-SMOKE-1 the staging smoke is FAIL by default and PASS only when every check passes', async () => {
  const responder = (responses) => async (url) => {
    const key = Object.keys(responses).find((needle) => url.includes(needle));
    return responses[key] ?? { status: 500, headers: {}, body: '' };
  };

  const good = {
    '/health/live': {
      status: 200,
      headers: {
        'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'access-control-allow-origin': 'https://grants.salesos.se',
      },
      body: '{"ok":true}',
    },
    '/health/ready': { status: 200, headers: {}, body: '{}' },
    '/health': { status: 200, headers: {}, body: '{"ok":true}' },
    '/v1/contract': { status: 200, headers: {}, body: '{}' },
    '/v1/companies': { status: 401, headers: {}, body: '{}' },
    '/definitely-not-a-route': {
      status: 404,
      headers: { 'content-security-policy': "default-src 'self'" },
      body: '{}',
    },
  };

  const pass = await runSmoke({ baseUrl: 'http://127.0.0.1:1', apiKey: 'k', timeoutMs: 10 }, responder(good));
  assert.equal(pass.ok, true, JSON.stringify(pass.results.filter((r) => !r.ok)));
  assert.equal(pass.results.length, 9);

  // A wildcard origin alone must fail the run: that is a real staging mistake.
  const wildcard = await runSmoke(
    { baseUrl: 'http://127.0.0.1:1', apiKey: 'k', timeoutMs: 10 },
    responder({ ...good, '/health/live': { ...good['/health/live'], headers: { ...good['/health/live'].headers, 'access-control-allow-origin': '*' } } }),
  );
  assert.equal(wildcard.ok, false);
  assert.ok(wildcard.results.some((r) => r.id === 'S-08' && !r.ok));

  // An open /v1/companies is a security regression, not a smoke test detail.
  const open = await runSmoke(
    { baseUrl: 'http://127.0.0.1:1', apiKey: 'k', timeoutMs: 10 },
    responder({ ...good, '/v1/companies': { status: 200, headers: {}, body: '[]' } }),
  );
  assert.equal(open.ok, false);
  assert.ok(open.results.some((r) => r.id === 'S-05' && !r.ok));
});

test('T-SMOKE-2 a transport error is a failed check, not a crash', async () => {
  const report = await runSmoke({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 10 }, async () => {
    throw new Error('ECONNREFUSED');
  });
  assert.equal(report.ok, false);
  assert.equal(report.failed, 9);
  assert.match(report.results[0].detail, /ECONNREFUSED/);
});
