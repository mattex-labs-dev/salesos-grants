import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const script = fileURLToPath(new URL('../scripts/ops/freshness-check.cjs', import.meta.url));
const { assessFreshness } = require('../scripts/ops/freshness-check.cjs');

/**
 * The 2026-10-23 incident (issue #6) was not only a failed timer: nobody noticed.
 * A timer that stops, or a manifest that stops advancing, is invisible without
 * an explicit age assertion. These tests pin that assertion.
 */

function fixture(entries, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-freshness-'));
  fs.chmodSync(dir, 0o700);
  try {
    if (entries !== null) {
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version: 1, entries }), { mode: 0o600 });
    }
    return run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const entry = (createdAt, file = 'grants-runtime-a.enc.json') => ({
  file,
  label: 'scheduled',
  createdAt,
  bytes: 2048,
  sha256: 'a'.repeat(64),
  counts: { companies: 1, applications: 1, webhooks: 0, dispatchLog: 0 },
});

test('T-FRESH-1: a recent backup is fresh', () => fixture([entry('2026-10-29T00:00:00.000Z')], (dir) => {
  const result = spawnSync(process.execPath, [
    script, '--out-dir', dir, '--max-age-hours', '26', '--now', '2026-10-29T06:00:00.000Z',
  ], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /FRESHNESS_PASS/);
}));

test('T-FRESH-2: a stale backup fails, so a stopped timer cannot go unnoticed', () => fixture([entry('2026-10-20T00:00:00.000Z')], (dir) => {
  const result = spawnSync(process.execPath, [
    script, '--out-dir', dir, '--max-age-hours', '26', '--now', '2026-10-29T06:00:00.000Z',
  ], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /FRESHNESS_FAIL: newest backup is .*h old/);
}));

test('T-FRESH-3: no manifest at all fails — "never backed up" is not "fresh"', () => fixture(null, (dir) => {
  const result = spawnSync(process.execPath, [script, '--out-dir', dir, '--max-age-hours', '26'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no backup has ever completed here/);
}));

test('T-FRESH-4: a manifest with zero entries fails', () => fixture([], (dir) => {
  const result = spawnSync(process.execPath, [script, '--out-dir', dir, '--max-age-hours', '26'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no backup entries recorded/);
}));

test('T-FRESH-5: a corrupt manifest fails closed and alerts', () => fixture(null, (dir) => {
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{not json', { mode: 0o600 });
  const alertLog = path.join(dir, 'alert.jsonl');
  const result = spawnSync(process.execPath, [
    script, '--out-dir', dir, '--max-age-hours', '26', '--alert-command', `cat >> ${JSON.stringify(alertLog)}`,
  ], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unreadable\/corrupt/);
  const events = fs.readFileSync(alertLog, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(events[0].event, 'backup_missing_or_stale');
}));

test('T-FRESH-6: a future-dated entry is rejected rather than trusted', () => fixture([entry('2027-01-01T00:00:00.000Z')], (dir) => {
  const result = spawnSync(process.execPath, [
    script, '--out-dir', dir, '--max-age-hours', '26', '--now', '2026-10-29T06:00:00.000Z',
  ], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /in the future/);
}));

test('T-FRESH-7: the newest entry decides, not the oldest', () => {
  const verdict = assessFreshness(
    [entry('2026-10-01T00:00:00.000Z', 'old.enc.json'), entry('2026-10-29T05:00:00.000Z', 'new.enc.json')],
    { maxAgeHours: 26, now: '2026-10-29T06:00:00.000Z' },
  );
  assert.equal(verdict.fresh, true);
  assert.equal(verdict.file, 'new.enc.json');
});

test('T-FRESH-8: usage errors exit 2 without pretending success', () => fixture([entry('2026-10-29T00:00:00.000Z')], (dir) => {
  const noDir = spawnSync(process.execPath, [script, '--max-age-hours', '26'], { encoding: 'utf8' });
  assert.equal(noDir.status, 2);
  const badAge = spawnSync(process.execPath, [script, '--out-dir', dir, '--max-age-hours', '0'], { encoding: 'utf8' });
  assert.equal(badAge.status, 2);
}));
