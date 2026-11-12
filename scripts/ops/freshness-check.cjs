#!/usr/bin/env node
'use strict';
/**
 * Backup freshness / missing-run detection.
 *
 * Issue #6's real damage was not the failed run — it was that nobody knew. A
 * timer that stops running, or a manifest that stops advancing, is invisible
 * unless something asserts on age. This check is meant to run on a schedule of
 * its own (or in CI against a mounted archive directory) and to fail loudly:
 *
 *   - no manifest at all                → fail
 *   - manifest present but no entries    → fail
 *   - newest entry older than --max-age-hours → fail
 *   - newest entry in the future (clock skew / forged manifest) → fail
 *   - manifest unreadable/corrupt        → fail
 *
 * It never touches the runtime and never needs the encryption key: freshness is
 * metadata, so this check keeps working even if the key is unavailable —
 * exactly when a silent failure is most likely to be the thing you need to see.
 *
 * Usage:
 *   node scripts/ops/freshness-check.cjs --out-dir DIR --max-age-hours N \
 *     [--now ISO8601] [--alert-command CMD]
 *
 * Exit codes: 0 = fresh; 1 = stale/missing; 2 = usage error.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { MANIFEST_NAME, readManifest } = require('./backup-run.cjs');

const HOUR_MS = 60 * 60 * 1000;

function parseArgs(argv) {
  const options = {};
  const take = (name, index) => {
    const value = argv[index];
    if (!value) throw new Error(`${name} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out-dir') options.outDir = take(arg, ++i);
    else if (arg === '--max-age-hours') options.maxAgeHours = Number(take(arg, ++i));
    else if (arg === '--now') options.now = take(arg, ++i);
    else if (arg === '--alert-command') options.alertCommand = take(arg, ++i);
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`unknown option ${arg}`);
  }
  return options;
}

function emitAlert(event, alertCommand) {
  const line = JSON.stringify(event);
  process.stderr.write(`ALERT ${line}\n`);
  if (!alertCommand) return;
  const result = spawnSync(alertCommand, { shell: true, input: `${line}\n`, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`ALERT_DELIVERY_FAIL: ${(result.stderr || '').trim() || `exit ${result.status}`}\n`);
    return;
  }
  process.stderr.write(
    `ALERT_DELIVERED ${JSON.stringify({ event: event.event, severity: event.severity, delivered: true, at: new Date().toISOString() })}\n`,
  );
}

/** Pure assessment, so the decision is testable without shelling out. */
function assessFreshness(entries, options) {
  const now = options.now ? new Date(options.now) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error('--now is not a valid timestamp');
  if (!Array.isArray(entries) || entries.length === 0) {
    return { fresh: false, reason: 'no backup entries recorded' };
  }
  const newest = entries[entries.length - 1];
  const created = new Date(newest.createdAt);
  if (Number.isNaN(created.getTime())) {
    return { fresh: false, reason: `newest entry has an unparseable timestamp (${newest.createdAt})` };
  }
  const ageHours = (now.getTime() - created.getTime()) / HOUR_MS;
  if (ageHours < -1) {
    // More than an hour in the future is not clock skew we can forgive.
    return { fresh: false, reason: `newest backup is ${Math.abs(ageHours).toFixed(1)}h in the future`, ageHours };
  }
  if (ageHours > options.maxAgeHours) {
    return { fresh: false, reason: `newest backup is ${ageHours.toFixed(1)}h old, limit is ${options.maxAgeHours}h`, ageHours };
  }
  return { fresh: true, ageHours, file: newest.file, counts: newest.counts };
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`FRESHNESS_FAIL: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log('usage: freshness-check.cjs --out-dir DIR --max-age-hours N [--now ISO] [--alert-command CMD]');
    return;
  }
  if (!options.outDir) {
    console.error('FRESHNESS_FAIL: --out-dir is required');
    process.exitCode = 2;
    return;
  }
  if (!Number.isFinite(options.maxAgeHours) || options.maxAgeHours <= 0) {
    console.error('FRESHNESS_FAIL: --max-age-hours must be a positive number');
    process.exitCode = 2;
    return;
  }

  const outDir = path.resolve(options.outDir);
  try {
    if (!fs.existsSync(path.join(outDir, MANIFEST_NAME))) {
      throw new Error(`no ${MANIFEST_NAME} in ${outDir} — no backup has ever completed here`);
    }
    const manifest = readManifest(outDir);
    if (manifest.corrupt) throw new Error(`${MANIFEST_NAME} is unreadable/corrupt`);
    const verdict = assessFreshness(manifest.entries, options);
    if (!verdict.fresh) throw new Error(verdict.reason);
    console.log(`FRESHNESS_PASS ${JSON.stringify({ ageHours: Number(verdict.ageHours.toFixed(2)), file: verdict.file })}`);
  } catch (error) {
    const reason = error && error.message ? error.message : String(error);
    console.error(`FRESHNESS_FAIL: ${reason}`);
    emitAlert({
      event: 'backup_missing_or_stale',
      severity: 'critical',
      service: 'salesos-grants',
      reason,
      outDir,
      maxAgeHours: options.maxAgeHours,
      at: new Date().toISOString(),
    }, options.alertCommand);
    process.exitCode = 1;
  }
}

module.exports = { assessFreshness };

if (require.main === module) main();
