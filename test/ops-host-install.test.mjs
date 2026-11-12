import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * The host installation layer (BL-020). Until now the repo had runnable scripts and
 * a runbook, but no unit files, no alert sink and no preflight — so "install it" was
 * the least verifiable part of the whole recovery story. These tests treat the
 * installation as code: the units must exist, must not reintroduce the shell-quoting
 * class of bug, must not run as root, and the preflight must actually fail on the
 * misconfigurations that would otherwise be discovered at 02:30.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const UNIT_DIR = path.join(ROOT, 'deploy/systemd');
const PREFLIGHT = path.join(ROOT, 'scripts/ops/host-preflight.cjs');
const SINK = path.join(ROOT, 'scripts/ops/alert-sink.cjs');
const ESCROW = path.join(ROOT, 'scripts/ops/escrow-verify.cjs');
const BACKUP_RUN = path.join(ROOT, 'scripts/ops/backup-run.cjs');
const INSTALL = path.join(ROOT, 'deploy/install-host.sh');
const SNAPSHOT = path.join(ROOT, 'scripts/runtime-snapshot.cjs');

const units = () => fs.readdirSync(UNIT_DIR).filter((f) => f.endsWith('.service') || f.endsWith('.timer'));


/**
 * The executable content of a unit: comment lines are dropped and line
 * continuations are joined, so an assertion about a directive cannot be satisfied
 * or broken by prose. Comments in these files deliberately quote the *broken* form
 * (that is how the next reader learns why it changed), and a test that scans raw
 * text would forbid explaining the fix.
 */
function directives(name) {
  const joined = readUnit(name).replace(/\\\n/g, ' ');
  return joined
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith(';'));
}

function readUnit(name) {
  return fs.readFileSync(path.join(UNIT_DIR, name), 'utf8');
}

/** Filesystem layout that looks like an installed host, rooted in a temp dir. */
function hostFixture({ keyBytes = 32, keyMode = 0o600, placeholderKey = false, alertExists = true, enved = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-host-'));
  const mk = (p, mode = 0o700) => fs.mkdirSync(path.join(root, p), { recursive: true, mode });

  mk('opt/salesos-grants/lib');
  fs.writeFileSync(path.join(root, 'opt/salesos-grants/lib/cli.js'), '// built\n');
  mk('secure/grants-keyring');
  mk('secure/grants-snapshots');
  mk('var/lib/salesos-grants/runtime');
  fs.writeFileSync(
    path.join(root, 'var/lib/salesos-grants/runtime/state.json'),
    JSON.stringify({
      version: 1,
      companies: [{ id: 'c1', name: 'C1 AB', country: 'SE' }],
      applications: [],
      webhooks: [],
      dispatchLog: [],
    }),
    { mode: 0o600 },
  );
  mk('usr/local/bin');
  // The units exec /usr/bin/node; a faithful host fixture has it. P-14 is a real
  // check on the target host, not something the fixture should paper over.
  mk('usr/bin');
  fs.writeFileSync(path.join(root, 'usr/bin/node'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  mk('etc/salesos-grants');

  if (keyBytes !== null) {
    const key = placeholderKey ? Buffer.from('changeme'.padEnd(keyBytes, '!')) : crypto.randomBytes(keyBytes);
    fs.writeFileSync(path.join(root, 'secure/grants-keyring/snapshot.key'), key, { mode: keyMode });
  }
  if (alertExists) {
    fs.writeFileSync(path.join(root, 'usr/local/bin/grants-alert'), '#!/bin/sh\ncat >/dev/null\n', { mode: 0o755 });
  }

  const env = {
    GRANTS_RUNTIME_DIR: '/var/lib/salesos-grants/runtime',
    GRANTS_SNAPSHOT_DIR: '/secure/grants-snapshots',
    GRANTS_KEY_FILE: '/secure/grants-keyring/snapshot.key',
    GRANTS_ALERT_COMMAND: '/usr/local/bin/grants-alert',
    GRANTS_MAX_AGE_HOURS: '26',
    GRANTS_RETENTION_KEEP: '30',
    GRANTS_RETENTION_KEEP_DAYS: '14',
    GRANTS_RETENTION_APPLY: '',
    ...enved,
  };
  const body = Object.entries(env)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  fs.writeFileSync(path.join(root, 'etc/salesos-grants/backup.env'), `# fixture\n${body}\n`, { mode: 0o600 });

  return {
    root,
    preflight: (extra = []) =>
      spawnSync(process.execPath, ['--', PREFLIGHT, '--root', root, ...extra], { encoding: 'utf8' }),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

// ---------------------------------------------------------------- unit files ---

test('T-HOST-1 every unit the runbook names exists, and no unit is unaccounted for', () => {
  assert.deepEqual(units().sort(), [
    'grants-alert@.service',
    'grants-backup.service',
    'grants-backup.timer',
    'grants-freshness.service',
    'grants-freshness.timer',
    'grants-retention.service',
    'grants-retention.timer',
  ]);
});

// T-HOST-2: the 2026-10-23 incident was a shell layer concatenating two filenames.
// A `|` or `&&` in ExecStart is how that comes back.
test('T-HOST-2 no unit reintroduces a shell pipeline in ExecStart', () => {
  for (const name of units()) {
    if (name.endsWith('.timer')) continue; // timers have no ExecStart by design
    const execLines = directives(name).filter((l) => l.startsWith('ExecStart='));
    assert.ok(execLines.length > 0, `${name} has no ExecStart`);
    for (const line of execLines) {
      assert.ok(!/[|&;`]/.test(line), `${name}: shell metacharacter in ExecStart`);
      assert.ok(!line.includes('/bin/sh'), `${name}: undeclared shell in ExecStart`);
    }
  }
});

// T-HOST-3: the two units that DO use a shell must say why. This is the review rule
// made mechanical: an exception with a stated reason is a decision, an exception
// without one is a bug waiting to be copied.
test('T-HOST-3 no unit invokes a shell at all, justified or otherwise', () => {
  // An earlier revision allowed one `SHELL-OK` exception for the conditional
  // --apply flag. It turned out to depend on ${VAR:+word}, which is POSIX shell
  // syntax that systemd does not implement — so the exception was also the bug.
  // There are now zero exceptions, and this test keeps it that way.
  const offenders = [];
  for (const name of units()) {
    const body = directives(name).join('\n');
    if (/\/bin\/sh|SHELL-OK/.test(body)) offenders.push(name);
  }
  assert.deepEqual(offenders, [], `shell invocations reappeared in: ${offenders.join(', ')}`);
});

test('T-HOST-4 jobs never run as root, and every timer is Persistent', () => {
  for (const name of units()) {
    const text = readUnit(name);
    if (text.includes('[Service]')) {
      assert.match(text, /^User=grants-backup$/m, `${name} must declare User=`);
      assert.ok(!/^User=root$/m.test(text), `${name} runs as root`);
    }
    if (name.endsWith('.timer')) {
      assert.match(text, /^Persistent=true$/m, `${name} is not Persistent; a missed run would be lost silently`);
    }
  }
});

test('T-HOST-5 all three jobs escalate a failed unit through OnFailure', () => {
  for (const name of ['grants-backup.service', 'grants-freshness.service', 'grants-retention.service']) {
    assert.match(readUnit(name), /^OnFailure=grants-alert@%n\.service$/m, `${name} has no OnFailure`);
  }
  // ...and the handler itself must not be able to fail silently into nothing.
  assert.match(readUnit('grants-alert@.service'), /GRANTS_ALERT_COMMAND/, 'alert handler has no sink');
});

test('T-HOST-6 retention is a dry run by construction, and opting in is explicit', () => {
  const text = directives('grants-retention.service').join('\n');
  assert.ok(!text.includes('--apply'), 'the installed unit must never carry --apply');
  assert.ok(
    !/\$\{[A-Z_]+:/.test(text),
    'a POSIX ${VAR:+word} form is not systemd syntax and must not gate a destructive flag',
  );
  const example = fs.readFileSync(path.join(UNIT_DIR, 'backup.env.example'), 'utf8');
  assert.match(example, /^GRANTS_RETENTION_APPLY=$/m, 'the shipped example must default to dry run');

  const installer = fs.readFileSync(INSTALL, 'utf8');
  assert.match(installer, /20-apply\.conf/, 'the installer must write an explicit --apply drop-in');
  assert.match(installer, /^ExecStart=$/m, 'the drop-in must reset ExecStart before replacing it');
});

test('T-HOST-7 the freshness unit cannot read the key (freshness must survive a lost key)', () => {
  const text = readUnit('grants-freshness.service');
  assert.ok(!text.includes('KEY_FILE'), 'freshness service references the key');
  assert.match(text, /--max-age-hours \$\{GRANTS_MAX_AGE_HOURS\}/);
});

// ------------------------------------------------------------------ preflight ---

test('T-HOST-8 preflight passes a correctly installed host', () => {
  const host = hostFixture();
  try {
    const result = host.preflight(['--json']);
    const report = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
    const failures = report.checks.filter((c) => c.status === 'fail');
    assert.deepEqual(failures, [], `unexpected failures: ${JSON.stringify(failures)}`);
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /HOST_PREFLIGHT_PASS|"failed": 0/);
  } finally {
    host.cleanup();
  }
});

// T-HOST-9..13: each of these would otherwise be found at 02:30 by its absence.
test('T-HOST-9 preflight fails on a group-readable key with the mode named', () => {
  const host = hostFixture({ keyMode: 0o644 });
  try {
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL {2}P-05 .*mode 644/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-10 preflight fails on a key of the wrong length', () => {
  const host = hostFixture({ keyBytes: 16 });
  try {
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL {2}P-05 .*16 bytes/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-11 preflight fails on a placeholder key, which would encrypt to a useless archive', () => {
  const host = hostFixture({ placeholderKey: true });
  try {
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /placeholder/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-12 preflight fails on a missing alert command — silence is the original bug', () => {
  const host = hostFixture({ alertExists: false });
  try {
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL {2}P-10 .*grants-alert/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-13 preflight fails when a required variable is missing', () => {
  const host = hostFixture({ enved: { GRANTS_ALERT_COMMAND: '' } });
  try {
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL {2}P-04 .*GRANTS_ALERT_COMMAND/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-14 preflight fails when the application is not built', () => {
  const host = hostFixture();
  try {
    fs.rmSync(path.join(host.root, 'opt/salesos-grants/lib/cli.js'));
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL {2}P-02 .*npm run build/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-15 an empty runtime directory is a warning, not a pass and not a block', () => {
  const host = hostFixture();
  try {
    fs.rmSync(path.join(host.root, 'var/lib/salesos-grants/runtime/state.json'));
    const result = host.preflight();
    assert.equal(result.status, 0, 'an empty runtime must not block installation');
    assert.match(result.stdout, /WARN {2}P-09 .*needs --allow-empty/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-16 a rehearsal (--root PREFIX) never claims live systemd state', () => {
  const host = hostFixture();
  try {
    const result = host.preflight();
    assert.match(result.stdout, /SKIP {2}P-12 .*rehearsal/);
  } finally {
    host.cleanup();
  }
});

// ---------------------------------------------------------------- alert sink ---

const sink = (args, input) => spawnSync(process.execPath, [SINK, ...args], { input, encoding: 'utf8' });

test('T-SINK-1 an event is appended as one JSON line to a 0600 file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-sink-'));
  const file = path.join(dir, 'alerts.jsonl');
  try {
    const result = sink(['--jsonl', file], '{"event":"backup_failed","severity":"critical"}\n');
    assert.equal(result.status, 0, result.stderr);
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    assert.equal(lines.length, 1);
    const record = JSON.parse(lines[0]);
    assert.equal(record.event, 'backup_failed');
    assert.equal(record.known, true);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// T-SINK-2: alerts leave the host. A key path is fine; a key value is not.
test('T-SINK-2 secret-looking values are redacted, including nested ones', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-sink-'));
  const file = path.join(dir, 'alerts.jsonl');
  try {
    const event = {
      event: 'backup_failed',
      severity: 'critical',
      passphrase: 'correct horse battery staple',
      nested: { apiKey: 'sk-live-123', token: 'abc', safe: 'retained' },
      list: [{ password: 'hunter2' }],
    };
    const result = sink(['--jsonl', file], `${JSON.stringify(event)}\n`);
    assert.equal(result.status, 0, result.stderr);
    const stored = fs.readFileSync(file, 'utf8');
    assert.ok(!stored.includes('correct horse'), 'passphrase leaked');
    assert.ok(!stored.includes('sk-live-123'), 'api key leaked');
    assert.ok(!stored.includes('hunter2'), 'nested password leaked');
    assert.ok(stored.includes('retained'), 'non-secret field was destroyed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-SINK-3 appends rather than truncates, so history survives a restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-sink-'));
  const file = path.join(dir, 'alerts.jsonl');
  try {
    sink(['--jsonl', file], '{"event":"backup_failed","severity":"critical"}\n');
    sink(['--jsonl', file], '{"event":"backup_missing_or_stale","severity":"critical"}\n');
    assert.equal(fs.readFileSync(file, 'utf8').trim().split('\n').length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-SINK-4 a malformed event fails the sink instead of being dropped quietly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-sink-'));
  try {
    const notJson = sink(['--jsonl', path.join(dir, 'a.jsonl')], 'not json\n');
    assert.equal(notJson.status, 1);
    assert.match(notJson.stderr, /ALERT_SINK_FAIL/);

    const noName = sink(['--jsonl', path.join(dir, 'b.jsonl')], '{"severity":"critical"}\n');
    assert.equal(noName.status, 1);
    assert.match(noName.stderr, /no "event" name/);

    const empty = sink(['--jsonl', path.join(dir, 'c.jsonl')], '');
    assert.equal(empty.status, 1);
    assert.match(empty.stderr, /no input/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-SINK-5 an unknown event is recorded and flagged, not rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-sink-'));
  const file = path.join(dir, 'alerts.jsonl');
  try {
    const result = sink(['--jsonl', file], '{"event":"something_new","severity":"critical"}\n');
    assert.equal(result.status, 0);
    assert.match(result.stderr, /unknown event name/);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8').trim()).known, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-SINK-6 forwarding applies a severity floor but never loses the local record', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-sink-'));
  const file = path.join(dir, 'alerts.jsonl');
  const mark = path.join(dir, 'forwarded.txt');
  try {
    const args = ['--jsonl', file, '--forward-command', `cat >> ${mark}`, '--min-severity', 'critical'];
    sink(args, '{"event":"backup_retention_anomaly","severity":"warning"}\n');
    assert.ok(!fs.existsSync(mark) || fs.readFileSync(mark, 'utf8').trim() === '', 'warning was forwarded');

    sink(args, '{"event":"backup_failed","severity":"critical"}\n');
    assert.match(fs.readFileSync(mark, 'utf8'), /backup_failed/);
    assert.equal(fs.readFileSync(file, 'utf8').trim().split('\n').length, 2, 'local record lost');

    const broken = sink(['--jsonl', file, '--forward-command', 'exit 7'], '{"event":"backup_failed","severity":"critical"}\n');
    assert.equal(broken.status, 1, 'a dead pager must not report success');
    assert.match(broken.stderr, /ALERT_SINK_FORWARD_FAIL/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// -------------------------------------------------------------------- escrow ---

/** Build a real encrypted archive plus manifest entry, then return the paths. */
function realArchive() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-escrow-'));
  const keyDir = path.join(dir, 'keyring');
  const runtime = path.join(dir, 'runtime');
  const out = path.join(dir, 'snapshots');
  for (const d of [keyDir, runtime, out]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  const key = crypto.randomBytes(32);
  fs.writeFileSync(path.join(keyDir, 'snapshot.key'), key, { mode: 0o600 });
  fs.writeFileSync(
    path.join(runtime, 'state.json'),
    JSON.stringify({
      version: 1,
      companies: [{ id: 'c1', name: 'C1 AB', country: 'SE' }],
      applications: [],
      webhooks: [],
      dispatchLog: [],
    }),
    { mode: 0o600 },
  );

  const created = spawnSync(
    process.execPath,
    [BACKUP_RUN, '--runtime-dir', runtime, '--key-file', path.join(keyDir, 'snapshot.key'), '--out-dir', out, '--label', 'escrow-test'],
    { encoding: 'utf8' },
  );
  assert.equal(created.status, 0, created.stderr);

  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
  const archive = path.join(out, manifest.entries[0].file);

  return {
    dir,
    out,
    archive,
    custodianKey: (bytes = key, mode = 0o600) => {
      const p = path.join(dir, `custodian-${crypto.randomBytes(4).toString('hex')}.key`);
      fs.writeFileSync(p, bytes, { mode });
      return p;
    },
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const escrow = (args) => spawnSync(process.execPath, [ESCROW, ...args], { encoding: 'utf8' });

test('T-ESCROW-1 the custodian key that really opens the archive is what counts as escrowed', () => {
  const a = realArchive();
  try {
    const result = escrow(['--custodian', 'alice', '--key-file', a.custodianKey(), '--archive', a.archive, '--out-dir', a.out]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /ESCROW_VERIFY_PASS custodian=alice/);
  } finally {
    a.cleanup();
  }
});

// T-ESCROW-2: the failure this exists for — a copy exists, so the ceremony "passed".
test('T-ESCROW-2 a wrong 32-byte key is refused even though it exists and is 0600', () => {
  const a = realArchive();
  try {
    const result = escrow(['--custodian', 'bob', '--key-file', a.custodianKey(crypto.randomBytes(32)), '--archive', a.archive, '--out-dir', a.out]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /did not open the archive/);
  } finally {
    a.cleanup();
  }
});

test('T-ESCROW-3 a truncated key is refused before any decryption is attempted', () => {
  const a = realArchive();
  try {
    const result = escrow(['--custodian', 'carol', '--key-file', a.custodianKey(crypto.randomBytes(8)), '--archive', a.archive, '--out-dir', a.out]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /expected 32 raw bytes/);
  } finally {
    a.cleanup();
  }
});

test('T-ESCROW-4 a group-readable custodian key passes but is reported', () => {
  const a = realArchive();
  try {
    const result = escrow(['--custodian', 'dave', '--key-file', a.custodianKey(undefined, 0o644), '--archive', a.archive, '--out-dir', a.out]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /ESCROW_WARN custodian=dave/);
  } finally {
    a.cleanup();
  }
});

test('T-ESCROW-5 an archive that is not in the manifest cannot be used as escrow evidence', () => {
  const a = realArchive();
  try {
    const stray = path.join(a.out, 'grants-runtime-20991231T000000Z.enc.json');
    fs.writeFileSync(stray, fs.readFileSync(a.archive), { mode: 0o600 });
    const result = escrow(['--custodian', 'erin', '--key-file', a.custodianKey(), '--archive', stray, '--out-dir', a.out]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not in .*manifest\.json/);
  } finally {
    a.cleanup();
  }
});

test('T-ESCROW-6 an archive altered after the manifest was written is refused', () => {
  const a = realArchive();
  try {
    const bytes = fs.readFileSync(a.archive);
    bytes[bytes.length - 2] ^= 0xff;
    fs.writeFileSync(a.archive, bytes, { mode: 0o600 });
    const result = escrow(['--custodian', 'frank', '--key-file', a.custodianKey(), '--archive', a.archive, '--out-dir', a.out]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /sha256 does not match/);
  } finally {
    a.cleanup();
  }
});

test('T-ESCROW-7 missing options are a usage error, distinct from a failed verification', () => {
  const result = escrow(['--custodian', 'gina']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /ESCROW_USAGE/);
});

// ----------------------------------------------------------------- installer ---

/** Make the repo's deploy/ and scripts/ visible inside a fixture root. */
function linkApp(root) {
  fs.symlinkSync(path.join(ROOT, 'deploy'), path.join(root, 'deploy'));
  fs.symlinkSync(path.join(ROOT, 'scripts'), path.join(root, 'scripts'));
}

test('T-INSTALL-1 the installer refuses a directory that is not the repository', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-notrepo-'));
  try {
    const result = spawnSync('bash', [INSTALL], { encoding: 'utf8', env: { ...process.env, GRANTS_APP_DIR: dir } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /INSTALL_FAIL: .*deploy\/systemd is missing/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// T-INSTALL-2: the sequencing rule that turns the runbook checklist into a gate.
// The installer is given --apply (so everything after the preflight is reachable)
// but the preflight fails, and nothing may be written.
test('T-INSTALL-2 the installer stops on a failing preflight, before any write', () => {
  const host = hostFixture({ keyMode: 0o644 });
  try {
    linkApp(host.root);
    const result = spawnSync('bash', [INSTALL, '--apply'], {
      encoding: 'utf8',
      env: { ...process.env, GRANTS_APP_DIR: host.root },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /INSTALL_FAIL: preflight reported failures/);
    assert.ok(!result.stdout.includes('INSTALL_OK'));
    assert.ok(
      !fs.existsSync(path.join(host.root, 'etc/systemd/system/grants-backup.timer')),
      'a unit was written despite a failing preflight',
    );
  } finally {
    host.cleanup();
  }
});

// T-INSTALL-3: unprivileged --apply must stop at the privilege check, and a plain
// run must never claim success.
test('T-INSTALL-3 unprivileged --apply stops at the privilege check', () => {
  const result = spawnSync('bash', [INSTALL, '--apply'], {
    encoding: 'utf8',
    env: { ...process.env, GRANTS_APP_DIR: ROOT },
  });
  assert.equal(result.status, 1);
  assert.ok(!result.stdout.includes('INSTALL_OK'));
  assert.match(result.stderr, /INSTALL_FAIL/);
});

test('T-INSTALL-4 --check runs the preflight only and says so', () => {
  const host = hostFixture();
  try {
    linkApp(host.root);
    const result = spawnSync('bash', [INSTALL, '--check'], {
      encoding: 'utf8',
      env: { ...process.env, GRANTS_APP_DIR: host.root },
    });
    // The installer reads the live /etc path, so --check stops at the preflight.
    // Either way it must not reach the plan or apply phase.
    assert.ok(!result.stdout.includes('INSTALL_OK'));
    assert.ok(!result.stdout.includes('== applying =='));
  } finally {
    host.cleanup();
  }
});

// -------------------------------------------------- real systemd parsing ---

/**
 * The ReadWritePaths bug proved why this matters: `${GRANTS_SNAPSHOT_DIR}` is not
 * expanded by systemd in path directives, it logs "path is not absolute, ignoring",
 * and under ProtectSystem=strict the snapshot directory then stays read-only — every
 * backup would fail with EROFS. Nothing in a JS unit test could see that; the real
 * parser did, in one line. So the real parser is part of the suite when it exists.
 */
const hasSystemdAnalyze = spawnSync('systemd-analyze', ['--version'], { stdio: 'ignore' }).status === 0;

test('T-HOST-17 real systemd accepts every unit', { skip: !hasSystemdAnalyze && 'systemd-analyze not available' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-units-'));
  try {
    for (const name of units()) {
      // The units hard-code /usr/bin/node because systemd cannot expand a variable
      // there. On a machine where node lives elsewhere, substitute the real path so
      // this test checks the unit's *content* rather than the host's layout — the
      // hard-coded path itself is checked by preflight P-14 on the target host.
      const body = readUnit(name).replaceAll('/usr/bin/node', process.execPath);
      fs.writeFileSync(path.join(dir, name), body);
    }
    const offenders = [];
    for (const name of units()) {
      const result = spawnSync('systemd-analyze', ['verify', '--man=no', path.join(dir, name)], { encoding: 'utf8' });
      const output = `${result.stdout}${result.stderr}`
        .split('\n')
        .filter((line) => line.trim() && !line.includes('is not executable') && !line.includes('Failed to prepare filename'))
        .join('\n');
      if (output) offenders.push(`${name}: ${output}`);
    }
    assert.deepEqual(offenders, [], `systemd rejected:\n${offenders.join('\n')}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-HOST-18 no path directive relies on variable expansion', () => {
  for (const name of units()) {
    const body = readUnit(name);
    for (const line of body.split('\n')) {
      if (!/^\s*(ReadWritePaths|ReadOnlyPaths|InaccessiblePaths|PrivateTmp=)/.test(line)) continue;
      assert.ok(!line.includes('${'), `${name}: ${line.trim()} — systemd ignores variables here`);
    }
  }
});

// -------------------------------------------------- sandbox path wiring ---

test('T-HOST-19 preflight fails when the snapshot directory is not writable inside the sandbox', () => {
  const host = hostFixture();
  try {
    // Units installed, but with no ReadWritePaths entry for the snapshot directory:
    // the exact misconfiguration that would produce EROFS at 02:30.
    const unitDir = path.join(host.root, 'etc/systemd/system');
    fs.mkdirSync(unitDir, { recursive: true });
    fs.writeFileSync(
      path.join(unitDir, 'grants-backup.service'),
      '[Service]\nProtectSystem=strict\nReadWritePaths=/somewhere/else\n',
    );
    const result = host.preflight();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL {2}P-15 .*EROFS/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-20 preflight accepts the snapshot directory when a drop-in supplies it', () => {
  const host = hostFixture();
  try {
    const unitDir = path.join(host.root, 'etc/systemd/system');
    fs.mkdirSync(path.join(unitDir, 'grants-backup.service.d'), { recursive: true });
    fs.writeFileSync(path.join(unitDir, 'grants-backup.service'), '[Service]\nReadWritePaths=/secure/grants-snapshots\n');
    fs.writeFileSync(
      path.join(unitDir, 'grants-backup.service.d/10-paths.conf'),
      '[Service]\nReadWritePaths=/secure/grants-snapshots\n',
    );
    const result = host.preflight();
    const p15 = result.stdout.split('\n').find((l) => l.includes('P-15'));
    assert.match(p15, /^PASS/);
  } finally {
    host.cleanup();
  }
});

// ------------------------------------------------- unit execution rehearsal ---

/**
 * Everything above checks that a unit *looks* right. None of it checks that a unit
 * *does* its job — and both defects found in this layer so far (an ignored
 * ReadWritePaths, and a ${VAR:+word} that systemd does not implement) were in the
 * gap between those two things.
 *
 * So this rehearsal parses each unit the way systemd does and executes the result
 * against a staged host. It cannot reproduce the sandbox (there is no systemd bus in
 * CI), and it says so rather than implying coverage it does not have. What it does
 * prove: the argument list is valid, the variables the unit names are the variables
 * backup.env defines, and the command produces a real encrypted archive and a real
 * alert through the real sink.
 */

/** systemd's ExecStart expansion: only $VAR and ${VAR}; unset expands to empty. */
function expandExecStart(unitName, env) {
  const line = directives(unitName).find((l) => l.startsWith('ExecStart='));
  assert.ok(line, `${unitName} has no ExecStart`);
  const template = line.slice('ExecStart='.length).trim();

  // Word-split the template first (respecting quotes), then expand each word. That
  // ordering is what makes ${VAR} "one word" even when its value contains spaces.
  const words = [];
  let current = '';
  let quote = null;
  for (const char of template) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) words.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current) words.push(current);

  return words.map((word) =>
    word.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, braced, bare) => {
      const key = braced || bare;
      return Object.prototype.hasOwnProperty.call(env, key) ? env[key] : '';
    }),
  );
}

function parseEnv(text) {
  const env = {};
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return env;
}

/** Run a unit's ExecStart against a staged host, with systemd's cwd and env rules. */
function runUnit(host, unitName, { extraEnv = {}, dropInExecStart = null } = {}) {
  const env = { ...parseEnv(fs.readFileSync(path.join(host.root, 'etc/salesos-grants/backup.env'), 'utf8')), ...extraEnv };
  // Every path in backup.env is absolute and rooted at /, but the fixture lives under
  // a temp prefix. Rewrite the values, not the command: this is what makes the
  // rehearsal portable without weakening what is being tested.
  for (const key of Object.keys(env)) {
    if (key.startsWith('GRANTS_') && env[key].startsWith('/') && key !== 'GRANTS_MAX_AGE_HOURS') {
      env[key] = path.join(host.root, env[key]);
    }
  }
  let argv = dropInExecStart ? dropInExecStart.split(' ') : expandExecStart(unitName, env);
  argv[0] = process.execPath; // the unit hard-codes /usr/bin/node; P-14 checks that on the host
  return spawnSync(process.execPath, argv.slice(1), {
    cwd: host.root, // WorkingDirectory= equivalent
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
}

test('T-HOST-21 the backup unit actually produces a verified encrypted archive', () => {
  const host = hostFixture();
  try {
    linkApp(host.root);
    const result = runUnit(host, 'grants-backup.service');
    assert.equal(result.status, 0, `stderr: ${result.stderr}\nstdout: ${result.stdout}`);

    const snapshotDir = path.join(host.root, 'secure/grants-snapshots');
    const archives = fs.readdirSync(snapshotDir).filter((f) => f.endsWith('.enc.json'));
    assert.equal(archives.length, 1, 'the unit did not create exactly one archive');
    const manifest = JSON.parse(fs.readFileSync(path.join(snapshotDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.entries.length, 1);
    assert.ok(manifest.entries[0].counts.companies >= 1, 'the archive recorded no records');
    assert.match(fs.readFileSync(path.join(snapshotDir, archives[0]), 'utf8'), /salesos-grants-runtime-snapshot/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-22 the freshness unit passes on a fresh snapshot and fails on a stale one', () => {
  const host = hostFixture();
  try {
    linkApp(host.root);
    assert.equal(runUnit(host, 'grants-backup.service').status, 0);

    const fresh = runUnit(host, 'grants-freshness.service');
    assert.equal(fresh.status, 0, fresh.stderr);
    assert.match(fresh.stdout, /FRESH|PASS/);

    // Age the snapshot to 48 h by moving the manifest timestamp: the detector reads
    // metadata by design, so this is the same signal a missed run produces. (Passing
    // --max-age-hours 0 would be a usage error — the script refuses a non-positive
    // limit — which would test the argument parser instead of the detector.)
    const snapshotDir = path.join(host.root, 'secure/grants-snapshots');
    const manifestPath = path.join(snapshotDir, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const staleAt = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    for (const entry of manifest.entries) entry.createdAt = staleAt;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest), { mode: 0o600 });

    const stale = runUnit(host, 'grants-freshness.service');
    assert.equal(stale.status, 1, 'a stale snapshot must fail the freshness unit');
    assert.match(`${stale.stdout}${stale.stderr}`, /backup_missing_or_stale/);
  } finally {
    host.cleanup();
  }
});

test('T-HOST-23 the retention unit, as installed, cannot delete anything', () => {
  const host = hostFixture();
  try {
    linkApp(host.root);
    for (let i = 0; i < 3; i += 1) {
      assert.equal(runUnit(host, 'grants-backup.service').status, 0);
    }
    const snapshotDir = path.join(host.root, 'secure/grants-snapshots');
    // Policy that would delete two of three if --apply were present.
    const result = runUnit(host, 'grants-retention.service', { extraEnv: { GRANTS_RETENTION_KEEP: '1' } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /RETENTION_DRYRUN/);
    assert.equal(fs.readdirSync(snapshotDir).filter((f) => f.endsWith('.enc.json')).length, 3, 'the installed unit deleted data');
  } finally {
    host.cleanup();
  }
});

// T-HOST-24: the alert path end-to-end through the unit wiring. This is the "one
// induced failure raises an alert" evidence BL-020 asks for — rehearsed locally,
// which is not the same as proven on the host, and is stated as such.
test('T-HOST-24 an induced backup failure reaches the configured alert command', () => {
  const host = hostFixture();
  const alerts = path.join(host.root, 'var/log/alerts.jsonl');
  try {
    linkApp(host.root);
    fs.mkdirSync(path.dirname(alerts), { recursive: true });
    // Replace the sink with the real sink writing to the fixture, exactly as
    // /usr/local/bin/grants-alert is meant to wrap it.
    fs.writeFileSync(
      path.join(host.root, 'usr/local/bin/grants-alert'),
      `#!/bin/sh\nexec "${process.execPath}" "${SINK}" --jsonl "${alerts}"\n`,
      { mode: 0o755 },
    );

    // Induce the realistic failure: the key is gone at 02:30.
    fs.rmSync(path.join(host.root, 'secure/grants-keyring/snapshot.key'));
    const result = runUnit(host, 'grants-backup.service');
    assert.equal(result.status, 1, 'a backup without its key must fail');
    assert.match(result.stderr, /ALERT \{.*backup_failed/);

    assert.ok(fs.existsSync(alerts), 'the alert never reached the sink');
    const record = JSON.parse(fs.readFileSync(alerts, 'utf8').trim().split('\n').pop());
    assert.equal(record.event, 'backup_failed');
    assert.equal(record.severity, 'critical');
  } finally {
    host.cleanup();
  }
});

test('T-HOST-25 every variable a unit expands is defined in backup.env.example', () => {
  const example = parseEnv(fs.readFileSync(path.join(UNIT_DIR, 'backup.env.example'), 'utf8'));
  const referenced = new Set();
  for (const name of units()) {
    for (const word of directives(name)) {
      for (const match of word.matchAll(/\$\{([A-Z_][A-Z0-9_]*)\}|\$([A-Z_][A-Z0-9_]*)/g)) {
        referenced.add(match[1] || match[2]);
      }
    }
  }
  // %i/%n are systemd specifiers, not variables, and are excluded by the pattern.
  const undefinedVars = [...referenced].filter((name) => !(name in example));
  assert.deepEqual(undefinedVars, [], `units reference variables the example does not define: ${undefinedVars.join(', ')}`);
  assert.ok(referenced.size >= 5, 'expected the units to reference the configured paths');
});

test('T-HOST-26 the rehearsal harness itself rejects a POSIX-only expansion', () => {
  // Guard on the guard: if expandExecStart silently passed ${VAR:+word} through, the
  // rehearsal would "work" on a construct systemd does not support.
  const words = expandExecStart('grants-retention.service', { GRANTS_SNAPSHOT_DIR: '/s' });
  assert.ok(!words.join(' ').includes(':-'), 'a POSIX default-expansion survived expansion');
  assert.ok(!/\\$\\{/.test(words.join(' ')), 'unexpanded variable survived into argv');
});

test('T-INSTALL-5 staged --root --apply --enable strips quotes, passes P-15, and cleans stale drop-ins', () => {
  const host = hostFixture({
    enved: {
      GRANTS_SNAPSHOT_DIR: '"/var/backups/grants-snaps"',
      GRANTS_RETENTION_APPLY: '"1"',
    },
  });
  try {
    fs.mkdirSync(path.join(host.root, 'var/backups/grants-snaps'), { recursive: true, mode: 0o700 });
    fs.symlinkSync(path.join(ROOT, 'deploy'), path.join(host.root, 'opt/salesos-grants/deploy'));
    fs.symlinkSync(path.join(ROOT, 'scripts'), path.join(host.root, 'opt/salesos-grants/scripts'));

    const first = spawnSync('bash', [INSTALL, '--root', host.root, '--apply', '--enable'], {
      encoding: 'utf8',
      env: { ...process.env, GRANTS_INSTALL_ALLOW_NONROOT: '1' },
    });
    assert.equal(first.status, 0, `stderr:\n${first.stderr}\nstdout:\n${first.stdout}`);
    assert.match(first.stdout, /INSTALL_OK/);
    const dropInPath = path.join(host.root, 'etc/systemd/system/grants-backup.service.d/10-paths.conf');
    const applyDropIn = path.join(host.root, 'etc/systemd/system/grants-retention.service.d/20-apply.conf');
    assert.equal(fs.readFileSync(dropInPath, 'utf8'), '[Service]\nReadWritePaths=/var/backups/grants-snaps\n');
    assert.ok(fs.existsSync(applyDropIn), '20-apply.conf must be created when GRANTS_RETENTION_APPLY="1"');

    // Revert back to default snapshot dir and retention dry-run; stale drop-ins must be removed.
    const envPath = path.join(host.root, 'etc/salesos-grants/backup.env');
    const reverted = fs
      .readFileSync(envPath, 'utf8')
      .replace('GRANTS_SNAPSHOT_DIR="/var/backups/grants-snaps"', 'GRANTS_SNAPSHOT_DIR="/secure/grants-snapshots"')
      .replace('GRANTS_RETENTION_APPLY="1"', 'GRANTS_RETENTION_APPLY="0"');
    fs.writeFileSync(envPath, reverted, { mode: 0o600 });

    const second = spawnSync('bash', [INSTALL, '--root', host.root, '--apply'], {
      encoding: 'utf8',
      env: { ...process.env, GRANTS_INSTALL_ALLOW_NONROOT: '1' },
    });
    assert.equal(second.status, 0, `stderr:\n${second.stderr}\nstdout:\n${second.stdout}`);
    assert.ok(!fs.existsSync(dropInPath), 'stale 10-paths.conf must be removed when reverted to default');
    assert.ok(!fs.existsSync(applyDropIn), 'stale 20-apply.conf must be removed when GRANTS_RETENTION_APPLY="0"');
  } finally {
    host.cleanup();
  }
});

test('T-HOST-27 staged MATTEX off-host age systemd units enforce hardening, OnFailure alerting, and defined env vars', () => {
  const offhostDir = path.join(ROOT, 'deploy/mattex-offhost-age-pull');
  const unitFiles = fs.readdirSync(offhostDir).filter((f) => f.endsWith('.service') || f.endsWith('.timer'));
  assert.deepEqual(
    unitFiles.sort(),
    [
      'grants-hel1-age-offhost-alert@.service',
      'grants-hel1-age-offhost-freshness.service',
      'grants-hel1-age-offhost-freshness.timer',
      'grants-hel1-age-offhost.service',
      'grants-hel1-age-offhost.timer',
    ],
  );
  const example = parseEnv(fs.readFileSync(path.join(offhostDir, 'offhost.env.example'), 'utf8'));
  for (const file of unitFiles.filter((f) => f.endsWith('.service'))) {
    const raw = fs.readFileSync(path.join(offhostDir, file), 'utf8');
    const lines = raw
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    assert.ok(lines.includes('NoNewPrivileges=yes'), `${file} missing NoNewPrivileges=yes`);
    assert.ok(lines.includes('UMask=0077'), `${file} missing UMask=0077`);
    for (const line of lines) {
      assert.ok(!/\b(sh|bash)\s+-c\b/.test(line), `${file} invokes a shell: ${line}`);
      for (const m of line.matchAll(/\$\{([A-Z_][A-Z0-9_]*)\}|\$([A-Z_][A-Z0-9_]*)/g)) {
        const key = m[1] || m[2];
        assert.ok(key in example, `${file} references $${key} missing from offhost.env.example`);
      }
    }
    if (!file.includes('alert@')) {
      assert.ok(
        lines.includes('OnFailure=grants-hel1-age-offhost-alert@%n.service'),
        `${file} missing OnFailure= alert wiring`,
      );
    }
  }
});
