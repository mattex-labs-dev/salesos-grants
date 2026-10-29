import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const retention = fileURLToPath(new URL('../scripts/ops/backup-retention.cjs', import.meta.url));
const backupRun = fileURLToPath(new URL('../scripts/ops/backup-run.cjs', import.meta.url));
const { planRetention } = require('../scripts/ops/backup-retention.cjs');

/**
 * Retention is the one operation here that deletes customer-recovery material.
 * Every test below is therefore about what it REFUSES to delete as much as what
 * it removes.
 */

const entry = (n, createdAt) => ({
  file: `grants-runtime-${n}.enc.json`,
  label: 'scheduled',
  createdAt,
  bytes: 100 + n,
  sha256: crypto.createHash('sha256').update(`payload-${n}`).digest('hex'),
  counts: { companies: 1, applications: 0, webhooks: 0, dispatchLog: 0 },
});

function fixture(count, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-retention-'));
  fs.chmodSync(dir, 0o700);
  const entries = [];
  try {
    for (let n = 1; n <= count; n += 1) {
      const record = entry(n, `2026-10-${String(10 + n).padStart(2, '0')}T00:00:00.000Z`);
      const payload = Buffer.from(`payload-${n}`);
      fs.writeFileSync(path.join(dir, record.file), payload, { mode: 0o600 });
      record.bytes = payload.length;
      record.sha256 = crypto.createHash('sha256').update(payload).digest('hex');
      entries.push(record);
    }
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version: 1, entries }), { mode: 0o600 });
    return run({ dir, entries });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const invoke = (args) => spawnSync(process.execPath, [retention, ...args], { encoding: 'utf8' });

test('T-RET-1: dry run is the default and deletes nothing', () => fixture(5, ({ dir }) => {
  const before = fs.readdirSync(dir).sort();
  const result = invoke(['--out-dir', dir, '--keep', '2']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /RETENTION_DRYRUN/);
  assert.deepEqual(fs.readdirSync(dir).sort(), before, 'no file removed without --apply');
}));

test('T-RET-2: --apply keeps the newest N and removes the rest', () => fixture(5, ({ dir }) => {
  const result = invoke(['--out-dir', dir, '--keep', '2', '--apply']);
  assert.equal(result.status, 0, result.stderr);
  const remaining = fs.readdirSync(dir).filter((n) => n.endsWith('.enc.json')).sort();
  assert.deepEqual(remaining, ['grants-runtime-4.enc.json', 'grants-runtime-5.enc.json']);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.entries.map((e) => e.file), remaining, 'manifest tracks what survives');
}));

test('T-RET-3: the newest entry is never deleted, even with a keep of 1 against many', () => fixture(4, ({ dir }) => {
  const result = invoke(['--out-dir', dir, '--keep', '1', '--apply']);
  assert.equal(result.status, 0, result.stderr);
  const remaining = fs.readdirSync(dir).filter((n) => n.endsWith('.enc.json'));
  assert.deepEqual(remaining, ['grants-runtime-4.enc.json']);
}));

test('T-RET-4: --keep 0 is refused as a usage error', () => fixture(3, ({ dir }) => {
  const result = invoke(['--out-dir', dir, '--keep', '0', '--apply']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--keep must be an integer >= 1/);
  assert.equal(fs.readdirSync(dir).filter((n) => n.endsWith('.enc.json')).length, 3);
}));

test('T-RET-5: an archive that no longer matches the manifest is kept as evidence and alerts', () => fixture(4, ({ dir }) => {
  // Corrupt the second-oldest file: it is a prune candidate, but must survive.
  fs.writeFileSync(path.join(dir, 'grants-runtime-2.enc.json'), Buffer.from('tampered'), { mode: 0o600 });
  const alertLog = path.join(dir, 'alerts.jsonl');
  const result = invoke(['--out-dir', dir, '--keep', '2', '--apply', '--alert-command', `cat >> ${JSON.stringify(alertLog)}`]);
  assert.equal(result.status, 1, 'an anomaly is reported through the exit code');
  assert.ok(fs.existsSync(path.join(dir, 'grants-runtime-2.enc.json')), 'mismatched archive preserved');
  assert.match(fs.readFileSync(alertLog, 'utf8'), /backup_retention_anomaly/);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.ok(manifest.entries.some((e) => e.file === 'grants-runtime-2.enc.json'), 'manifest row kept for the anomaly');
}));

test('T-RET-6: an entry whose file is already gone has its manifest row dropped without failing', () => fixture(4, ({ dir }) => {
  fs.rmSync(path.join(dir, 'grants-runtime-1.enc.json'));
  const result = invoke(['--out-dir', dir, '--keep', '2', '--apply']);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.ok(!manifest.entries.some((e) => e.file === 'grants-runtime-1.enc.json'));
}));

test('T-RET-7: orphan archives are only pruned on request, and never partial files', () => fixture(3, ({ dir }) => {
  fs.writeFileSync(path.join(dir, 'grants-runtime-1999.enc.json'), 'orphan', { mode: 0o600 });
  fs.writeFileSync(path.join(dir, '.grants-snapshot-partial-1-abc'), 'partial', { mode: 0o600 });

  const without = invoke(['--out-dir', dir, '--keep', '3', '--apply']);
  assert.equal(without.status, 0, without.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'grants-runtime-1999.enc.json')), 'orphan kept by default');

  const withPrune = invoke(['--out-dir', dir, '--keep', '3', '--apply', '--prune-orphans']);
  assert.equal(withPrune.status, 0, withPrune.stderr);
  assert.ok(!fs.existsSync(path.join(dir, 'grants-runtime-1999.enc.json')), 'orphan pruned on request');
  assert.ok(fs.existsSync(path.join(dir, '.grants-snapshot-partial-1-abc')), 'partial files are left for the operator');
}));

test('T-RET-8: an unmanaged or corrupt directory is refused', () => fixture(2, ({ dir }) => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-retention-empty-'));
  try {
    const noManifest = invoke(['--out-dir', empty, '--keep', '1', '--apply']);
    assert.equal(noManifest.status, 1);
    assert.match(noManifest.stderr, /refusing to prune an unmanaged directory/);
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }

  fs.writeFileSync(path.join(dir, 'manifest.json'), '{broken', { mode: 0o600 });
  const corrupt = invoke(['--out-dir', dir, '--keep', '1', '--apply']);
  assert.equal(corrupt.status, 1);
  assert.match(corrupt.stderr, /refusing to prune on unreadable evidence/);
}));

test('T-RET-9: the policy is pure and keeps the newest N regardless of input order', () => {
  const entries = [entry(1, '2026-10-11T00:00:00.000Z'), entry(2, '2026-10-12T00:00:00.000Z'), entry(3, '2026-10-13T00:00:00.000Z')];
  const plan = planRetention(entries, { keep: 2, now: '2026-10-20T00:00:00.000Z' });
  assert.deepEqual(plan.prune.map((e) => e.file), ['grants-runtime-1.enc.json']);
  assert.deepEqual(plan.keep.map((e) => e.file), ['grants-runtime-2.enc.json', 'grants-runtime-3.enc.json']);
});

test('T-RET-10: --keep-days protects young entries even outside the count window', () => {
  const entries = [entry(1, '2026-10-01T00:00:00.000Z'), entry(2, '2026-10-19T00:00:00.000Z'), entry(3, '2026-10-19T12:00:00.000Z')];
  const plan = planRetention(entries, { keep: 1, keepDays: 7, now: '2026-10-20T00:00:00.000Z' });
  assert.deepEqual(plan.prune.map((e) => e.file), ['grants-runtime-1.enc.json']);
});

test('T-RET-11: a real backup run then retention leaves a restorable archive', () => fixture(0, ({ dir }) => {
  // End-to-end with the actual backup runner, so retention is proven against
  // archives this product really produces rather than synthetic ones.
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-retention-e2e-'));
  try {
    const runtime = path.join(base, 'runtime');
    const snapshots = path.join(base, 'snapshots');
    const keyFile = path.join(base, 'key');
    fs.mkdirSync(runtime, { mode: 0o700 });
    fs.mkdirSync(snapshots, { mode: 0o700 });
    fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600 });
    fs.writeFileSync(path.join(runtime, 'state.json'), JSON.stringify({
      version: 1,
      companies: [{ id: 'a', name: 'A AB', country: 'SE' }],
      applications: [], webhooks: [], dispatchLog: [],
    }), { mode: 0o600 });

    for (const day of ['2026-10-27', '2026-10-28', '2026-10-29']) {
      const run = spawnSync(process.execPath, [
        backupRun, '--runtime-dir', runtime, '--key-file', keyFile, '--out-dir', snapshots, '--now', `${day}T02:30:00.000Z`,
      ], { encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
    }
    const before = fs.readdirSync(snapshots).filter((n) => n.endsWith('.enc.json')).sort();
    assert.equal(before.length, 3);

    const pruned = invoke(['--out-dir', snapshots, '--keep', '2', '--apply']);
    assert.equal(pruned.status, 0, pruned.stderr);
    const after = fs.readdirSync(snapshots).filter((n) => n.endsWith('.enc.json')).sort();
    assert.equal(after.length, 2);

    // The survivor must still authenticate and hold the record.
    const newest = after[after.length - 1];
    const list = path.join(base, 'list.nul');
    fs.writeFileSync(list, Buffer.from(`${newest}\0`, 'utf8'));
    const verify = spawnSync(process.execPath, [
      fileURLToPath(new URL('../scripts/ops/verify-remote.cjs', import.meta.url)),
      '--list-nul', list, '--out-dir', snapshots, '--key-file', keyFile,
    ], { encoding: 'utf8' });
    assert.equal(verify.status, 0, verify.stderr);
    assert.match(verify.stdout, /VERIFY_REMOTE_PASS/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}));
