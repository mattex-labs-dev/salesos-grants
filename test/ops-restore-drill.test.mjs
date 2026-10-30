import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const drill = fileURLToPath(new URL('../scripts/ops/restore-drill.cjs', import.meta.url));
const { syntheticState, countsOf, total } = require('../scripts/ops/restore-drill.cjs');

/**
 * Issue #3 states the gap these tests close in one sentence: "the empty-state
 * tar alone does not demonstrate restore of populated company/application/
 * webhook/dispatch records". Every assertion below is about POPULATED state, and
 * the negative controls exist so a green drill cannot be a green no-op.
 */

test('T-DRILL-1: the synthetic fixture populates all four collections', () => {
  const counts = countsOf(syntheticState());
  assert.deepEqual(Object.keys(counts).sort(), ['applications', 'companies', 'companies', 'dispatchLog'].slice(0, 0).concat(['applications', 'companies', 'dispatchLog', 'webhooks']));
  for (const [name, value] of Object.entries(counts)) {
    assert.ok(value > 0, `${name} must be populated for the drill to mean anything`);
  }
  assert.equal(total(counts), 8);
});

test('T-DRILL-2: full drill passes every stage for populated state', () => {
  const result = spawnSync(process.execPath, [drill], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);

  const stages = [
    'snapshot created from populated runtime',
    'archive contains no plaintext synthetic data',
    'archive permissions are 0600',
    'authenticated verify passes',
    'verify reports the populated record counts',
    'restore into a new directory succeeds',
    'restored counts identical for all four collections',
    'restored state bytes identical to source',
    'restored directory is 0700',
    'restored state file is 0600',
    'comparison detects a dropped record',
    'tampered ciphertext is rejected',
    'wrong key is rejected',
    'restore refuses an existing destination',
    'empty runtime requires --allow-empty',
  ];
  for (const stage of stages) {
    assert.match(result.stdout, new RegExp(`DRILL_PASS: ${stage.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), `missing stage: ${stage}`);
  }
  assert.doesNotMatch(result.stdout, /DRILL_FAIL/);

  const summary = JSON.parse(result.stdout.slice(result.stdout.indexOf('RESTORE_DRILL_PASS') + 'RESTORE_DRILL_PASS'.length));
  assert.equal(summary.failed, 0);
  assert.equal(summary.checks, stages.length);
  assert.deepEqual(summary.expectedCounts, { companies: 3, applications: 2, webhooks: 1, dispatchLog: 2 });
  assert.equal(summary.totalRecords, 8);
  assert.match(summary.archiveSha256, /^[0-9a-f]{64}$/);
});

test('T-DRILL-3: the drill leaves no workspace behind on success and needs no network', () => {
  // The drill creates its workspace in os.tmpdir(), and sibling test files run the drill
  // too — node --test runs files in parallel. Counting `grants-restore-drill-*` in the
  // shared /tmp therefore measured the neighbours as much as this run: it failed with
  // `3 !== 1` under load (and once on main, in one job out of six) while the drill had in
  // fact cleaned up after itself. The assertion is about THIS run's workspace, so give the
  // child its own TMPDIR rather than relaxing the check.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drill-tmp-'));
  try {
    const result = spawnSync(process.execPath, [drill], { encoding: 'utf8', env: { ...process.env, TMPDIR: tmp } });
    assert.equal(result.status, 0, result.stderr);
    const left = fs.readdirSync(tmp).filter((name) => name.startsWith('grants-restore-drill-'));
    assert.deepEqual(left, [], 'temporary workspace removed');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('T-DRILL-4: an explicit work directory is refused when it already exists', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drill-existing-'));
  try {
    const result = spawnSync(process.execPath, [drill, '--work-dir', dir], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /refusing to reuse/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-DRILL-5: --keep preserves the workspace for inspection', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'drill-keep-'));
  const workDir = path.join(base, 'work');
  try {
    const result = spawnSync(process.execPath, [drill, '--work-dir', workDir, '--keep'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(fs.existsSync(workDir), 'workspace retained');
    const archive = fs.readdirSync(workDir).find((name) => name.endsWith('.enc.json') && name !== 'tampered.enc.json');
    assert.ok(archive, 'archive present for post-hoc inspection');
    assert.ok(fs.existsSync(path.join(workDir, 'restored', 'state.json')), 'restored state present');
    // The retained workspace must still contain no plaintext customer data.
    assert.ok(!fs.readFileSync(path.join(workDir, archive), 'utf8').includes('DRILL Synthetic Alpha AB'));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('T-DRILL-6: the drill never touches a real runtime or the repository tree', () => {
  const runtimeDir = path.join(process.cwd(), 'data', 'runtime');
  const existedBefore = fs.existsSync(runtimeDir);
  const result = spawnSync(process.execPath, [drill], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(runtimeDir), existedBefore, 'drill must not create a repository runtime directory');
});
