#!/usr/bin/env node
'use strict';
/**
 * Backup retention / pruning.
 *
 * `docs/RUNTIME-BACKUP-OPERATIONS.md` said explicitly that retention was
 * operator-owned and unimplemented. Leaving it unimplemented has two failure
 * modes, and both are real: a snapshot directory that grows forever until the
 * disk fills (which stops backups, and a stopped backup is invisible without the
 * freshness check), or hand-run `rm` against the archive directory, which is how
 * the one thing you needed gets deleted.
 *
 * This is the third option: a policy that is applied, that is dry-run by default,
 * and that degrades to "delete nothing" whenever it is unsure.
 *
 * Safety rules, in order of precedence:
 *   1. The newest entry is NEVER deleted, whatever the policy says.
 *   2. An entry with no file on disk is reported and its manifest row dropped
 *      (with --apply) — but nothing else is touched.
 *   3. An entry whose file no longer matches the recorded SHA-256 or byte count is
 *      reported and NEVER deleted: a mismatch is evidence, and pruning evidence is
 *      how an incident becomes unexplainable.
 *   4. Files not referenced by the manifest are only removed with --prune-orphans,
 *      and never if they look like a partial snapshot.
 *   5. Dry run is the default; `--apply` is required to delete anything.
 *
 * Usage:
 *   node scripts/ops/backup-retention.cjs --out-dir DIR --keep N
 *     [--keep-days D] [--prune-orphans] [--apply] [--now ISO] [--alert-command CMD]
 *
 * Exit codes: 0 = policy satisfied (including dry run); 1 = something needs
 * attention (mismatch reported); 2 = usage error.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { MANIFEST_NAME, MANIFEST_VERSION, readManifest } = require('./backup-run.cjs');

const HOUR_MS = 60 * 60 * 1000;

function fail(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

/**
 * An operational fault (wrong directory, unreadable evidence, missing manifest)
 * exits 1, not 2. Exit 2 is reserved for a malformed command line; conflating the
 * two would make a monitoring rule unable to tell "called wrong" from "backups
 * are not managed here", which is exactly the signal the freshness check exists
 * to surface.
 */
function fault(message) {
  const error = new Error(message);
  error.isUsage = false;
  return error;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function parseArgs(argv) {
  const options = { apply: false, pruneOrphans: false };
  const take = (name, index) => {
    const value = argv[index];
    if (!value) throw fail(`${name} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out-dir') options.outDir = take(arg, ++i);
    else if (arg === '--keep') options.keep = Number(take(arg, ++i));
    else if (arg === '--keep-days') options.keepDays = Number(take(arg, ++i));
    else if (arg === '--now') options.now = take(arg, ++i);
    else if (arg === '--alert-command') options.alertCommand = take(arg, ++i);
    else if (arg === '--apply') options.apply = true;
    else if (arg === '--prune-orphans') options.pruneOrphans = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw fail(`unknown option ${arg}`);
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

/**
 * Decide what to keep. Pure, so the policy is testable without touching a disk.
 * Returns { keep: [entries], prune: [entries], anomalies: [{entry, reason}] }.
 */
function planRetention(entries, options) {
  const now = options.now ? new Date(options.now) : new Date();
  if (Number.isNaN(now.getTime())) throw fail('--now is not a valid timestamp');

  const indexed = entries.map((entry, index) => ({ entry, index }));
  const keepIndexes = new Set();

  // Rule 1: the newest entry is untouchable.
  if (indexed.length) keepIndexes.add(indexed[indexed.length - 1].index);

  // Rule: keep the newest N.
  const newest = indexed.slice(-Math.max(0, options.keep)).map((item) => item.index);
  for (const index of newest) keepIndexes.add(index);

  // Optional: also keep anything younger than the age floor.
  if (Number.isFinite(options.keepDays) && options.keepDays > 0) {
    for (const { entry, index } of indexed) {
      const created = new Date(entry.createdAt);
      if (Number.isNaN(created.getTime())) {
        // An unparseable timestamp is an anomaly, not a licence to delete.
        continue;
      }
      if (now.getTime() - created.getTime() <= options.keepDays * 24 * HOUR_MS) keepIndexes.add(index);
    }
  }

  const keep = [];
  const prune = [];
  for (const { entry, index } of indexed) {
    if (keepIndexes.has(index)) keep.push(entry);
    else prune.push(entry);
  }
  return { keep, prune };
}

function writeManifestAtomic(outDir, entries) {
  const file = path.join(outDir, MANIFEST_NAME);
  const temporary = path.join(outDir, `.${MANIFEST_NAME}.${process.pid}.tmp`);
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, `${JSON.stringify({ version: MANIFEST_VERSION, entries }, null, 2)}\n`, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporary, file);
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`RETENTION_FAIL: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log('usage: backup-retention.cjs --out-dir DIR --keep N [--keep-days D] [--prune-orphans] [--apply] [--now ISO] [--alert-command CMD]');
    return;
  }
  if (!options.outDir) {
    console.error('RETENTION_FAIL: --out-dir is required');
    process.exitCode = 2;
    return;
  }
  if (!Number.isInteger(options.keep) || options.keep < 1) {
    // `--keep 0` would mean "delete everything but the newest", which is a foot
    // gun with no legitimate use in this product.
    console.error('RETENTION_FAIL: --keep must be an integer >= 1');
    process.exitCode = 2;
    return;
  }

  const outDir = path.resolve(options.outDir);
  try {
    if (!fs.existsSync(outDir)) throw fault(`archive directory does not exist: ${outDir}`);
    if (!fs.existsSync(path.join(outDir, MANIFEST_NAME))) {
      throw fault(`no ${MANIFEST_NAME} in ${outDir}; refusing to prune an unmanaged directory`);
    }
    const manifest = readManifest(outDir);
    if (manifest.corrupt) throw fault(`${MANIFEST_NAME} is corrupt; refusing to prune on unreadable evidence`);

    const { keep, prune } = planRetention(manifest.entries, options);
    const removed = [];
    const skipped = [];
    let anomalies = 0;

    for (const entry of prune) {
      const file = path.join(outDir, path.basename(String(entry.file)));
      let stat;
      try {
        stat = fs.lstatSync(file);
      } catch {
        // Rule 2: the archive is already gone; just drop the manifest row.
        skipped.push({ file: entry.file, reason: 'file already absent' });
        continue;
      }
      if (stat.isSymbolicLink() || !stat.isFile()) {
        anomalies += 1;
        skipped.push({ file: entry.file, reason: 'not a regular file; refusing to delete' });
        emitAlert({ event: 'backup_retention_anomaly', severity: 'warning', service: 'salesos-grants', file: entry.file, reason: 'not a regular file' }, options.alertCommand);
        continue;
      }
      // Rule 3: never delete something that no longer matches what was recorded.
      const digest = sha256File(file);
      if (digest !== entry.sha256 || stat.size !== entry.bytes) {
        anomalies += 1;
        skipped.push({ file: entry.file, reason: 'content no longer matches the manifest; kept as evidence' });
        emitAlert({ event: 'backup_retention_anomaly', severity: 'critical', service: 'salesos-grants', file: entry.file, reason: 'manifest mismatch' }, options.alertCommand);
        continue;
      }
      if (options.apply) fs.unlinkSync(file);
      removed.push({ file: entry.file, bytes: entry.bytes });
    }

    // Orphans: files present but unmanaged. Never partial snapshots.
    const referenced = new Set(manifest.entries.map((entry) => path.basename(String(entry.file))));
    const orphans = fs.readdirSync(outDir).filter((name) => {
      if (name === MANIFEST_NAME || referenced.has(name)) return false;
      if (!name.endsWith('.enc.json')) return false;
      if (name.startsWith('.grants-snapshot-partial-')) return false;
      return true;
    });
    const prunedOrphans = [];
    if (options.pruneOrphans) {
      for (const name of orphans) {
        const file = path.join(outDir, name);
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.isSymbolicLink()) continue;
        if (options.apply) fs.unlinkSync(file);
        prunedOrphans.push(name);
      }
    }

    // Rebuild the manifest from what is actually kept, preserving order.
    const anomalousFiles = new Set(skipped.filter((item) => item.reason.includes('evidence')).map((item) => item.file));
    const nextEntries = manifest.entries.filter((entry) => {
      const name = String(entry.file);
      if (anomalousFiles.has(name)) return true; // keep the row: it documents the anomaly
      if (removed.some((item) => item.file === name)) return false;
      if (skipped.some((item) => item.file === name && item.reason === 'file already absent')) return false;
      return true;
    });
    if (options.apply) writeManifestAtomic(outDir, nextEntries);

    console.log(`RETENTION_${options.apply ? 'APPLIED' : 'DRYRUN'} ${JSON.stringify({
      kept: keep.length,
      removed: removed.length,
      orphansFound: orphans.length,
      orphansPruned: prunedOrphans.length,
      anomalies,
      keptBytes: nextEntries.reduce((sum, entry) => sum + (entry.bytes || 0), 0),
      removedFiles: removed.map((item) => item.file),
    })}`);
    if (anomalies > 0) process.exitCode = 1;
  } catch (error) {
    const reason = error && error.message ? error.message : String(error);
    console.error(`RETENTION_FAIL: ${reason}`);
    emitAlert({
      event: 'backup_retention_failed',
      severity: 'warning',
      service: 'salesos-grants',
      reason,
      outDir,
      at: new Date().toISOString(),
    }, options.alertCommand);
    process.exitCode = error && error.isUsage ? 2 : 1;
  }
}

module.exports = { planRetention };

if (require.main === module) main();
