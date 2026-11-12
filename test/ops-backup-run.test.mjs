import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const backupRun = fileURLToPath(new URL('../scripts/ops/backup-run.cjs', import.meta.url));
const verifyRemote = fileURLToPath(new URL('../scripts/ops/verify-remote.cjs', import.meta.url));

const stamp = '2026-10-29T00:00:00.000Z';
const populated = {
  version: 1,
  companies: [
    { id: 'demo-alpha', name: 'Demo Alpha AB', country: 'SE' },
    { id: 'demo-beta', name: 'Demo Beta AB', country: 'NO' },
  ],
  applications: [
    { id: 'app-1', companyId: 'demo-alpha', grantId: 'grant-1', status: 'drafting', lang: 'sv', createdAt: stamp, updatedAt: stamp },
  ],
  webhooks: [
    { id: 'hook-1', url: 'https://example.invalid/hook', createdAt: stamp, thresholdDays: 5 },
  ],
  dispatchLog: [
    { key: 'hook-1/grant-1', hookId: 'hook-1', sentAt: stamp },
  ],
};

/**
 * Fixture: a private runtime directory, a private archive directory and a real
 * 32-byte key file. Mirrors the layout `docs/RUNTIME-RECOVERY.md` prescribes.
 */
function fixture(run) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-backup-run-'));
  fs.chmodSync(base, 0o700);
  const runtime = path.join(base, 'runtime');
  const outDir = path.join(base, 'snapshots');
  const keyFile = path.join(base, 'snapshot.key');
  fs.mkdirSync(runtime, { mode: 0o700 });
  fs.mkdirSync(outDir, { mode: 0o700 });
  fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });
  const env = { runtime, outDir, keyFile, base };
  const invoke = (args, extra = {}) =>
    spawnSync(process.execPath, [backupRun, ...args], { encoding: 'utf8', ...extra });
  try {
    return run({ ...env, invoke });
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

function writePopulated(runtime) {
  fs.writeFileSync(path.join(runtime, 'state.json'), JSON.stringify(populated), { mode: 0o600 });
}

test('T-BKP-1: a populated runtime produces a verified archive and a manifest entry', () => fixture(({ runtime, outDir, keyFile, invoke }) => {
  writePopulated(runtime);
  const result = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /BACKUP_PASS/);

  const payload = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
  assert.deepEqual(payload.counts, { companies: 2, applications: 1, webhooks: 1, dispatchLog: 1 });

  const archive = path.join(outDir, payload.file);
  assert.ok(fs.existsSync(archive), 'archive written');
  assert.equal(fs.statSync(archive).mode & 0o777, 0o600);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex'), payload.sha256);
  assert.ok(!fs.readFileSync(archive, 'utf8').includes('Demo Alpha AB'), 'no plaintext in archive');

  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.entries.length, 1);
  assert.equal(manifest.entries[0].file, payload.file);
  assert.equal(manifest.entries[0].counts.companies, 2);
  assert.equal(manifest.entries[0].sha256, payload.sha256);
}));

test('T-BKP-2: an empty runtime is refused unless --allow-empty is explicit', () => fixture(({ runtime, outDir, keyFile, invoke }) => {
  const refused = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /BACKUP_FAIL/);
  assert.match(refused.stderr, /--allow-empty/);

  const allowed = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--allow-empty', '--now', stamp]);
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.match(allowed.stdout, /BACKUP_PASS/);
}));

test('T-BKP-3: a failing backup emits an alert event, and no alert is silent', () => fixture(({ runtime, outDir, keyFile, base, invoke }) => {
  writePopulated(runtime);
  const alertLog = path.join(base, 'alerts.jsonl');
  const alertCommand = `cat >> ${JSON.stringify(alertLog)}`;
  fs.chmodSync(outDir, 0o700);
  const result = invoke([
    '--runtime-dir', path.join(base, 'does-not-exist'),
    '--key-file', keyFile,
    '--out-dir', outDir,
    '--alert-command', alertCommand,
  ]);
  assert.equal(result.status, 1);
  // stderr always carries the event, so the journal sees it even with no sink.
  assert.match(result.stderr, /ALERT \{.*"event":"backup_failed"/);
  assert.match(result.stderr, /ALERT_DELIVERED \{.*"event":"backup_failed".*"delivered":true/);
  assert.ok(fs.existsSync(alertLog), 'alert command received the event');
  const events = fs.readFileSync(alertLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'backup_failed');
  assert.equal(events[0].severity, 'critical');
  assert.equal(events[0].service, 'salesos-grants');

  // When the alert sink fails, ALERT_DELIVERED / "delivered":true must NOT be emitted.
  const failedSink = invoke([
    '--runtime-dir', path.join(base, 'does-not-exist'),
    '--key-file', keyFile,
    '--out-dir', outDir,
    '--alert-command', 'exit 2',
  ]);
  assert.equal(failedSink.status, 1);
  assert.match(failedSink.stderr, /ALERT_DELIVERY_FAIL/);
  assert.doesNotMatch(failedSink.stderr, /"delivered":true/);
}));

test('T-BKP-4: a placeholder key is refused instead of producing a green backup nobody can restore', () => fixture(({ runtime, outDir, keyFile, invoke }) => {
  writePopulated(runtime);
  const placeholder = Buffer.alloc(32, 'x');
  placeholder.write('replace-me', 0);
  placeholder.write('000000000000000000000000000000', 10);
  fs.rmSync(keyFile);
  fs.writeFileSync(keyFile, Buffer.from('replace-me-placeholder-key-000000', 'utf8'), { mode: 0o600, flag: 'wx' });
  const result = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /placeholder|32 binary bytes/);
}));

test('T-BKP-5: an existing archive is never overwritten', () => fixture(({ runtime, outDir, keyFile, invoke }) => {
  writePopulated(runtime);
  assert.equal(invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]).status, 0);
  const second = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /refusing to overwrite/);
  assert.equal(fs.readdirSync(outDir).filter((name) => name.endsWith('.enc.json')).length, 1);
}));

test('T-BKP-6: verify-remote accepts a safe NUL list and proves size + SHA + decryptability', () => fixture(({ runtime, outDir, keyFile, base, invoke }) => {
  writePopulated(runtime);
  const created = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  assert.equal(created.status, 0, created.stderr);
  const file = JSON.parse(created.stdout.slice(created.stdout.indexOf('{'))).file;

  const list = path.join(base, 'remote.nul');
  fs.writeFileSync(list, Buffer.from(`${file}\0`, 'utf8'));
  const verify = spawnSync(process.execPath, [
    verifyRemote, '--list-nul', list, '--out-dir', outDir, '--key-file', keyFile,
  ], { encoding: 'utf8' });
  assert.equal(verify.status, 0, verify.stderr);
  assert.match(verify.stdout, /VERIFY_REMOTE_PASS/);
  const payload = JSON.parse(verify.stdout.slice(verify.stdout.indexOf('{')));
  assert.equal(payload.count, 1);
  assert.equal(payload.archives[0].records, 5);
}));

test('T-BKP-7: verify-remote fails closed on a concatenated list (the 2026-10-23 signature)', () => fixture(({ runtime, outDir, keyFile, base, invoke }) => {
  writePopulated(runtime);
  const created = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  const file = JSON.parse(created.stdout.slice(created.stdout.indexOf('{'))).file;

  const list = path.join(base, 'remote.nul');
  fs.writeFileSync(list, Buffer.from(`${file}${file}\0`, 'utf8'));
  const verify = spawnSync(process.execPath, [
    verifyRemote, '--list-nul', list, '--out-dir', outDir, '--key-file', keyFile,
  ], { encoding: 'utf8' });
  assert.equal(verify.status, 1);
  assert.match(verify.stderr, /VERIFY_REMOTE_FAIL/);
  assert.match(verify.stderr, /concatenated|enumeration rejected/);
}));

test('T-BKP-8: verify-remote detects an archive altered after the backup', () => fixture(({ runtime, outDir, keyFile, base, invoke }) => {
  writePopulated(runtime);
  const created = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  const file = JSON.parse(created.stdout.slice(created.stdout.indexOf('{'))).file;
  // Replace with a structurally valid but different archive: size and SHA must differ.
  const target = path.join(outDir, file);
  const shifted = fs.readFileSync(target, 'utf8').replace('"version":2', '"version":2 ');
  fs.rmSync(target);
  fs.writeFileSync(target, shifted, { mode: 0o600 });

  const list = path.join(base, 'remote.nul');
  fs.writeFileSync(list, Buffer.from(`${file}\0`, 'utf8'));
  const verify = spawnSync(process.execPath, [
    verifyRemote, '--list-nul', list, '--out-dir', outDir, '--key-file', keyFile,
  ], { encoding: 'utf8' });
  assert.equal(verify.status, 1);
  assert.match(verify.stderr, /SHA-256 mismatch|size mismatch/);
}));

test('T-BKP-9: verify-remote refuses an empty enumeration', () => fixture(({ outDir, keyFile, base }) => {
  const list = path.join(base, 'empty.nul');
  fs.writeFileSync(list, Buffer.alloc(0));
  const verify = spawnSync(process.execPath, [
    verifyRemote, '--list-nul', list, '--out-dir', outDir, '--key-file', keyFile,
  ], { encoding: 'utf8' });
  assert.equal(verify.status, 1);
  assert.match(verify.stderr, /enumeration is empty/);
}));

test('T-BKP-10: verify-remote refuses an archive with an unknown manifest entry', () => fixture(({ runtime, outDir, keyFile, base, invoke }) => {
  writePopulated(runtime);
  const created = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  const file = JSON.parse(created.stdout.slice(created.stdout.indexOf('{'))).file;
  // A file that exists but was never recorded is not a proven backup.
  const orphan = 'grants-runtime-1999-01-01T00-00-00Z.enc.json';
  fs.copyFileSync(path.join(outDir, file), path.join(outDir, orphan));
  fs.chmodSync(path.join(outDir, orphan), 0o600);

  const list = path.join(base, 'remote.nul');
  fs.writeFileSync(list, Buffer.from(`${orphan}\0`, 'utf8'));
  const verify = spawnSync(process.execPath, [
    verifyRemote, '--list-nul', list, '--out-dir', outDir, '--key-file', keyFile,
  ], { encoding: 'utf8' });
  assert.equal(verify.status, 1);
  assert.match(verify.stderr, /no manifest entry/);
}));

test('T-BKP-11: a second backup appends to the manifest in chronological order', () => fixture(({ runtime, outDir, keyFile, invoke }) => {
  writePopulated(runtime);
  assert.equal(invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', '2026-10-28T00:00:00.000Z']).status, 0);
  assert.equal(invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', '2026-10-29T00:00:00.000Z']).status, 0);
  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.entries.length, 2);
  assert.deepEqual(manifest.entries.map((entry) => entry.createdAt), [
    '2026-10-28T00:00:00.000Z',
    '2026-10-29T00:00:00.000Z',
  ]);
  assert.notEqual(manifest.entries[0].file, manifest.entries[1].file, 'distinct archive names');
}));

test('T-BKP-12: a populated runtime collapsing to zero records raises a critical alert', () => fixture(({ runtime, outDir, keyFile, base, invoke }) => {
  writePopulated(runtime);
  const alertLog = path.join(base, 'alerts.jsonl');
  assert.equal(invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', '2026-10-28T00:00:00.000Z']).status, 0);

  // Simulate the state disappearing between runs: an empty runtime, explicitly allowed.
  fs.rmSync(path.join(runtime, 'state.json'));
  const result = invoke([
    '--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir,
    '--now', '2026-10-29T00:00:00.000Z', '--allow-empty',
    '--alert-command', `cat >> ${JSON.stringify(alertLog)}`,
  ]);
  assert.equal(result.status, 0, result.stderr);
  const events = fs.readFileSync(alertLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(events[0].event, 'backup_record_count_collapsed');
  assert.equal(events[0].previous.companies, 2);
  assert.equal(events[0].current.companies, 0);
}));

test('T-BKP-13: usage errors exit 2 and never claim a backup happened', () => fixture(({ keyFile, outDir }) => {
  const result = spawnSync(process.execPath, [backupRun, '--key-file', keyFile, '--out-dir', outDir], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /missing required option/);
  assert.ok(!result.stdout.includes('BACKUP_PASS'));
}));

test('T-BKP-14: --help documents the operator contract and exits 0', () => {
  const result = spawnSync(process.execPath, [backupRun, '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /--runtime-dir/);
  assert.match(result.stdout, /--alert-command/);
});

test('T-BKP-15: a missing archive directory is a hard failure, not an implicit mkdir', () => fixture(({ runtime, keyFile, base }) => {
  writePopulated(runtime);
  const absent = path.join(base, 'no-such-dir');
  const result = spawnSync(process.execPath, [backupRun, '--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', absent], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /archive directory does not exist/);
  assert.equal(fs.existsSync(absent), false, 'the runner must not create operator directories');
}));

test('T-BKP-16: a corrupt manifest does not block the next backup and is rebuilt', () => fixture(({ runtime, outDir, keyFile, invoke }) => {
  writePopulated(runtime);
  fs.writeFileSync(path.join(outDir, 'manifest.json'), '{truncated', { mode: 0o600 });
  const result = invoke(['--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', outDir, '--now', stamp]);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.entries.length, 1, 'manifest rebuilt from the new archive');
}));
