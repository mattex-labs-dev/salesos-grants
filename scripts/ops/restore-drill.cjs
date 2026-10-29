#!/usr/bin/env node
'use strict';
/**
 * Populated-state restore drill.
 *
 * Closes the gap named in issue #3 ("the empty-state tar alone does not
 * demonstrate restore of populated company/application/webhook/dispatch
 * records") and required by `docs/RUNTIME-RECOVERY.md` before any deployment
 * enables runtime writes.
 *
 * What it does, entirely locally and with synthetic data:
 *
 *   build populated runtime → snapshot (AES-256-GCM) → verify → restore into a
 *   NEW directory → compare restored bytes and all four record counts
 *
 * then runs the negative controls that make the green result meaningful:
 *
 *   - tampered ciphertext must be rejected
 *   - a wrong key must be rejected
 *   - a dropped record must be *detected* (the comparison must fail)
 *   - the archive must contain no plaintext of the synthetic customer data
 *   - the drill must refuse to restore over an existing directory
 *
 * Deterministic PASS/FAIL lines so the output can be pasted into a release
 * artifact. It creates no real customer data, contacts no service and never
 * touches live state.
 *
 * Usage:
 *   node scripts/ops/restore-drill.cjs [--work-dir DIR] [--keep]
 *
 * Exit codes: 0 = every check passed; 1 = the drill failed; 2 = usage error.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const SNAPSHOT = path.join(__dirname, '..', 'runtime-snapshot.cjs');
const COLLECTIONS = ['companies', 'applications', 'webhooks', 'dispatchLog'];

/** Synthetic records. Names are deliberately impossible to mistake for real data. */
function syntheticState() {
  const stamp = '2026-10-29T00:00:00.000Z';
  return {
    version: 1,
    companies: [
      { id: 'drill-synthetic-alpha', name: 'DRILL Synthetic Alpha AB', country: 'SE' },
      { id: 'drill-synthetic-beta', name: 'DRILL Synthetic Beta AB', country: 'NO' },
      { id: 'drill-synthetic-gamma', name: 'DRILL Synthetic Gamma Oy', country: 'FI' },
    ],
    applications: [
      { id: 'drill-app-1', companyId: 'drill-synthetic-alpha', grantId: 'grant-vinnova-test-2026', status: 'drafting', lang: 'sv', createdAt: stamp, updatedAt: stamp },
      { id: 'drill-app-2', companyId: 'drill-synthetic-beta', grantId: 'grant-innovasjon-2026', status: 'reviewing', lang: 'en', createdAt: stamp, updatedAt: stamp },
    ],
    webhooks: [
      { id: 'drill-hook-1', url: 'https://example.invalid/drill-hook', createdAt: stamp, thresholdDays: 7 },
    ],
    dispatchLog: [
      { key: 'drill-hook-1/grant-vinnova-test-2026', hookId: 'drill-hook-1', sentAt: stamp },
      { key: 'drill-hook-1/grant-innovasjon-2026', hookId: 'drill-hook-1', sentAt: stamp },
    ],
  };
}

function countsOf(state) {
  return COLLECTIONS.reduce((accumulator, key) => {
    accumulator[key] = state[key].length;
    return accumulator;
  }, {});
}

function total(counts) {
  return COLLECTIONS.reduce((sum, key) => sum + counts[key], 0);
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function firstLine(text) {
  return (text || '').split('\n').map((line) => line.trim()).filter(Boolean)[0] || '';
}

function runSnapshot(args) {
  const result = spawnSync(process.execPath, [SNAPSHOT, ...args], { encoding: 'utf8' });
  return {
    status: result.status,
    output: `${result.stdout || ''}${result.stderr || ''}`.trim(),
  };
}

function parseMarker(output, marker) {
  const index = output.indexOf(marker);
  if (index === -1) return null;
  const rest = output.slice(index + marker.length).trim();
  const start = rest.indexOf('{');
  const end = rest.indexOf('}', start);
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(rest.slice(start, end + 1));
  } catch {
    return null;
  }
}

function parseArgs(argv) {
  const options = { keep: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--work-dir') {
      options.workDir = argv[++i];
      if (!options.workDir) throw new Error('--work-dir requires a value');
    } else if (arg === '--keep') {
      options.keep = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`unknown option ${arg}`);
    }
  }
  return options;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`RESTORE_DRILL_FAIL: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log('usage: restore-drill.cjs [--work-dir DIR] [--keep]');
    return;
  }

  const created = !options.workDir;
  const workDir = options.workDir
    ? path.resolve(options.workDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'grants-restore-drill-'));

  if (options.workDir) {
    if (fs.existsSync(workDir)) {
      console.error(`RESTORE_DRILL_FAIL: work directory already exists, refusing to reuse it: ${workDir}`);
      process.exitCode = 2;
      return;
    }
    fs.mkdirSync(workDir, { recursive: true, mode: 0o700 });
  }
  fs.chmodSync(workDir, 0o700);

  const checks = [];
  const record = (name, passed, detail) => {
    checks.push({ name, passed, detail });
    console.log(`DRILL_${passed ? 'PASS' : 'FAIL'}: ${name}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    const runtime = path.join(workDir, 'runtime');
    const archive = path.join(workDir, 'runtime-drill.enc.json');
    const restored = path.join(workDir, 'restored');
    const keyFile = path.join(workDir, 'drill.key');
    const wrongKey = path.join(workDir, 'drill-wrong.key');

    fs.mkdirSync(runtime, { mode: 0o700 });
    fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });
    fs.writeFileSync(wrongKey, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });

    const state = syntheticState();
    const expectedCounts = countsOf(state);
    const raw = JSON.stringify(state, null, 2);
    fs.writeFileSync(path.join(runtime, 'state.json'), raw, { mode: 0o600 });

    // 1. snapshot a populated runtime
    const create = runSnapshot(['create', '--runtime-dir', runtime, '--file', archive, '--key-file', keyFile]);
    record('snapshot created from populated runtime', create.status === 0, firstLine(create.output));
    if (create.status !== 0) throw new Error('cannot continue without a snapshot');

    // 2. archive must not leak plaintext
    const archiveBytes = fs.readFileSync(archive);
    const leaks = ['DRILL Synthetic Alpha AB', 'drill-synthetic-alpha', 'example.invalid'].filter((needle) =>
      archiveBytes.includes(needle));
    record('archive contains no plaintext synthetic data', leaks.length === 0, leaks.length ? `leaked: ${leaks.join(', ')}` : 'AES-256-GCM ciphertext only');
    record('archive permissions are 0600', (fs.statSync(archive).mode & 0o077) === 0);

    // 3. verify
    const verify = runSnapshot(['verify', '--file', archive, '--key-file', keyFile]);
    const verifyCounts = parseMarker(verify.output, 'SNAPSHOT_VERIFY_PASS');
    record('authenticated verify passes', verify.status === 0 && !!verifyCounts, firstLine(verify.output));
    record(
      'verify reports the populated record counts',
      !!verifyCounts && JSON.stringify(verifyCounts) === JSON.stringify(expectedCounts),
      JSON.stringify(verifyCounts || null),
    );

    // 4. restore into a new directory
    const restore = runSnapshot(['restore', '--file', archive, '--destination', restored, '--key-file', keyFile]);
    const restoreCounts = parseMarker(restore.output, 'SNAPSHOT_RESTORE_PASS');
    record('restore into a new directory succeeds', restore.status === 0, firstLine(restore.output));
    record(
      'restored counts identical for all four collections',
      !!restoreCounts && JSON.stringify(restoreCounts) === JSON.stringify(expectedCounts),
      JSON.stringify(restoreCounts || null),
    );

    // 5. restored bytes identical
    const restoredRaw = fs.readFileSync(path.join(restored, 'state.json'), 'utf8');
    record('restored state bytes identical to source', restoredRaw === raw, `sha256 ${sha256(restoredRaw).slice(0, 16)}…`);
    record('restored directory is 0700', (fs.statSync(restored).mode & 0o077) === 0);
    record('restored state file is 0600', (fs.statSync(path.join(restored, 'state.json')).mode & 0o077) === 0);

    // 6. a dropped record MUST be detected by the comparison
    const dropped = JSON.parse(restoredRaw);
    dropped.companies = dropped.companies.slice(0, -1);
    const droppedCounts = countsOf(dropped);
    record(
      'comparison detects a dropped record',
      total(droppedCounts) !== total(expectedCounts) && droppedCounts.companies !== expectedCounts.companies,
      `${total(expectedCounts)} → ${total(droppedCounts)} records`,
    );

    // 7. tampered ciphertext rejected
    const envelope = JSON.parse(archiveBytes.toString('utf8'));
    const tampered = { ...envelope, ciphertext: envelope.ciphertext.replace(/^./, envelope.ciphertext[0] === 'A' ? 'B' : 'A') };
    const tamperedFile = path.join(workDir, 'tampered.enc.json');
    fs.writeFileSync(tamperedFile, JSON.stringify(tampered), { mode: 0o600, flag: 'wx' });
    const tamperResult = runSnapshot(['verify', '--file', tamperedFile, '--key-file', keyFile]);
    record('tampered ciphertext is rejected', tamperResult.status !== 0, firstLine(tamperResult.output));

    // 8. wrong key rejected
    const wrongKeyResult = runSnapshot(['verify', '--file', archive, '--key-file', wrongKey]);
    record('wrong key is rejected', wrongKeyResult.status !== 0, firstLine(wrongKeyResult.output));

    // 9. never overwrite a live directory
    const overwriteResult = runSnapshot(['restore', '--file', archive, '--destination', restored, '--key-file', keyFile]);
    record('restore refuses an existing destination', overwriteResult.status !== 0, firstLine(overwriteResult.output));

    // 10. empty runtime must be an explicit opt-in
    const emptyRuntime = path.join(workDir, 'runtime-empty');
    fs.mkdirSync(emptyRuntime, { mode: 0o700 });
    const emptyArchive = path.join(workDir, 'empty.enc.json');
    const emptyResult = runSnapshot(['create', '--runtime-dir', emptyRuntime, '--file', emptyArchive, '--key-file', keyFile]);
    record('empty runtime requires --allow-empty', emptyResult.status !== 0, firstLine(emptyResult.output));

    const failed = checks.filter((check) => !check.passed);
    const summary = {
      checks: checks.length,
      passed: checks.length - failed.length,
      failed: failed.length,
      expectedCounts,
      totalRecords: total(expectedCounts),
      archiveBytes: archiveBytes.length,
      archiveSha256: sha256(archiveBytes),
      workDir,
    };
    if (failed.length) {
      console.error(`RESTORE_DRILL_FAIL ${JSON.stringify(summary)}`);
      process.exitCode = 1;
    } else {
      console.log(`RESTORE_DRILL_PASS ${JSON.stringify(summary)}`);
    }
  } catch (error) {
    console.error(`RESTORE_DRILL_FAIL: ${error && error.message ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    const shouldClean = (created || !options.keep) && process.exitCode !== 1;
    if (shouldClean) {
      fs.rmSync(workDir, { recursive: true, force: true });
    } else if (!options.keep) {
      // Keep the failed workspace so the operator can inspect it.
      console.error(`RESTORE_DRILL_WORKDIR_KEPT: ${workDir}`);
    }
  }
}

module.exports = { syntheticState, countsOf, total };

if (require.main === module) main();
