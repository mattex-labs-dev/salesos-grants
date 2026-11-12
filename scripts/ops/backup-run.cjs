#!/usr/bin/env node
'use strict';
/**
 * Scheduled backup runner — the *operated* entry point around the offline
 * snapshot primitive.
 *
 * `scripts/runtime-snapshot.cjs` is the crypto/atomicity core and is deliberately
 * paranoid: it refuses an empty runtime, refuses an existing destination, and
 * refuses a lock. What it is not, as `docs/RUNTIME-RECOVERY.md` states honestly,
 * is an operational backup service. This file supplies the missing operational
 * shell and nothing more:
 *
 *   - one command a timer can run, with a single PASS/FAIL line,
 *   - a manifest next to the archives (counts, size, SHA-256, createdAt) so
 *     freshness and "is this archive real?" become checkable facts rather than
 *     a claim,
 *   - alert emission on every failure path (issue #6: the 2026-10-23 failure was
 *     silent, and earlier runs reported success for a 118-byte archive),
 *   - an explicit refusal to treat a directory-only or empty runtime as success
 *     unless `--allow-empty` is passed by an operator who means it.
 *
 * It still does NOT do: scheduling, off-host replication, retention, key escrow
 * or rotation. Those remain operator-owned and are tracked as separate work.
 *
 * Usage:
 *   node scripts/ops/backup-run.cjs \
 *     --runtime-dir /var/lib/salesos-grants/runtime \
 *     --key-file /secure/grants-keyring/snapshot.key \
 *     --out-dir /secure/grants-snapshots \
 *     [--allow-empty] [--label NAME] [--alert-command CMD] [--now ISO8601]
 *
 * Exit codes: 0 = snapshot created AND verified; 1 = backup failed; 2 = usage error.
 * Stdout contract: exactly one `BACKUP_PASS {...json...}` or `BACKUP_FAIL: reason`.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const SNAPSHOT = path.join(__dirname, '..', 'runtime-snapshot.cjs');
const MANIFEST_NAME = 'manifest.json';
const MANIFEST_VERSION = 1;

function fail(message, details = {}) {
  const error = new Error(message);
  error.details = details;
  return error;
}

/**
 * Filter the production example's placeholder so a copy-pasted `.env.production`
 * cannot make a backup "succeed" against a key nobody escrowed. Cheap, and it
 * catches the single most likely operator mistake.
 */
function assertKeyIsReal(keyFile) {
  const bytes = fs.readFileSync(keyFile);
  if (bytes.length !== 32) throw fail('key file must be exactly 32 binary bytes');
  const asText = bytes.toString('utf8');
  if (/^[\x20-\x7e]+$/.test(asText) && /replace|changeme|example|your-key/i.test(asText)) {
    throw fail('key file looks like a placeholder, not a generated key');
  }
}

function runSnapshot(command, args) {
  const result = spawnSync(process.execPath, [SNAPSHOT, command, ...args], { encoding: 'utf8' });
  const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
  if (result.status !== 0) {
    throw fail(`snapshot ${command} failed: ${firstLine(output) || `exit ${result.status}`}`);
  }
  return output;
}

function firstLine(text) {
  return (text || '').split('\n').map((line) => line.trim()).filter(Boolean)[0] || '';
}

/** Parse the `{...}` block that the snapshot script prints after its marker. */
function parseCounts(output, marker) {
  const index = output.indexOf(marker);
  if (index === -1) throw fail(`snapshot output missing ${marker}`);
  const rest = output.slice(index + marker.length).trim();
  const start = rest.indexOf('{');
  const end = rest.indexOf('}', start);
  if (start === -1 || end === -1) throw fail('snapshot output missing counts JSON');
  try {
    const counts = JSON.parse(rest.slice(start, end + 1));
    return normalizeCounts(counts);
  } catch {
    throw fail('snapshot counts are not valid JSON');
  }
}

function normalizeCounts(counts) {
  const keys = ['companies', 'applications', 'webhooks', 'dispatchLog'];
  const normalized = {};
  for (const key of keys) {
    const value = counts[key];
    if (!Number.isInteger(value) || value < 0) throw fail(`count ${key} is not a non-negative integer`);
    normalized[key] = value;
  }
  return normalized;
}

function totalRecords(counts) {
  return counts.companies + counts.applications + counts.webhooks + counts.dispatchLog;
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function timestampSlug(now) {
  // Sortable, second-resolution, no characters a remote shell or `find` could
  // split on. Deliberately not locale- or timezone-dependent.
  return now.replace(/[:.]/g, '-').replace(/Z$/, 'Z');
}

function readManifest(outDir) {
  const file = path.join(outDir, MANIFEST_NAME);
  if (!fs.existsSync(file)) return { version: MANIFEST_VERSION, entries: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!parsed || !Array.isArray(parsed.entries)) throw new Error('no entries array');
    return parsed;
  } catch {
    // A corrupt manifest must not stop tonight's backup; it is rebuilt from the
    // archive we are about to verify. The corruption itself is reported.
    return { version: MANIFEST_VERSION, entries: [], corrupt: true };
  }
}

function writeManifestAtomic(outDir, manifest) {
  const file = path.join(outDir, MANIFEST_NAME);
  const temporary = path.join(outDir, `.${MANIFEST_NAME}.${process.pid}.tmp`);
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporary, file);
}

function parseArgs(argv) {
  const options = { allowEmpty: false, label: undefined, alertCommand: undefined, now: undefined };
  const take = (name, index) => {
    const value = argv[index];
    if (!value) throw fail(`${name} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--runtime-dir') options.runtimeDir = take(arg, ++i);
    else if (arg === '--key-file') options.keyFile = take(arg, ++i);
    else if (arg === '--out-dir') options.outDir = take(arg, ++i);
    else if (arg === '--label') options.label = take(arg, ++i);
    else if (arg === '--alert-command') options.alertCommand = take(arg, ++i);
    else if (arg === '--now') options.now = take(arg, ++i);
    else if (arg === '--allow-empty') options.allowEmpty = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw fail(`unknown option ${arg}`);
  }
  return options;
}

/**
 * Emit an alert event. Sink-agnostic by design: the operator supplies any
 * command; it receives one JSON object on stdin. When no command is configured
 * the event still goes to stderr, so a timer or journal capture sees it — the
 * failure mode of the 2026-10-23 incident was silence, not a missing provider.
 */
function emitAlert(event, alertCommand) {
  const line = JSON.stringify(event);
  process.stderr.write(`ALERT ${line}\n`);
  if (!alertCommand) return;
  const result = spawnSync(alertCommand, { shell: true, input: `${line}\n`, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`ALERT_DELIVERY_FAIL: ${firstLine(result.stderr) || `exit ${result.status}`}\n`);
    return;
  }
  process.stderr.write(
    `ALERT_DELIVERED ${JSON.stringify({ event: event.event, severity: event.severity, delivered: true, at: new Date().toISOString() })}\n`,
  );
}

function main() {
  const startedAt = new Date().toISOString();
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`BACKUP_FAIL: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log('usage: backup-run.cjs --runtime-dir DIR --key-file KEY --out-dir DIR [--allow-empty] [--label NAME] [--alert-command CMD] [--now ISO]');
    return;
  }
  const missing = ['runtimeDir', 'keyFile', 'outDir'].filter((key) => !options[key]);
  if (missing.length) {
    console.error(`BACKUP_FAIL: missing required option(s): ${missing.join(', ')}`);
    process.exitCode = 2;
    return;
  }

  const outDir = path.resolve(options.outDir);
  const runtimeDir = path.resolve(options.runtimeDir);
  const keyFile = path.resolve(options.keyFile);
  const now = options.now || startedAt;
  const label = options.label || 'scheduled';

  try {
    if (!fs.existsSync(outDir)) throw fail(`archive directory does not exist: ${outDir}`);
    if (!fs.existsSync(keyFile)) throw fail(`key file does not exist: ${keyFile}`);
    if (!fs.existsSync(runtimeDir)) throw fail(`runtime directory does not exist: ${runtimeDir}`);
    assertKeyIsReal(keyFile);

    const file = path.join(outDir, `grants-runtime-${timestampSlug(now)}.enc.json`);
    if (fs.existsSync(file)) throw fail(`refusing to overwrite an existing archive: ${path.basename(file)}`);

    const createArgs = ['--runtime-dir', runtimeDir, '--file', file, '--key-file', keyFile];
    if (options.allowEmpty) createArgs.push('--allow-empty');
    const created = runSnapshot('create', createArgs);
    const counts = parseCounts(created, 'SNAPSHOT_PASS');

    // Verify immediately: an archive that was never read back is a hypothesis,
    // not a backup. Issue #6 is precisely the case where "created" was reported
    // as success for something that held no state.
    const verifyArgs = ['--file', file, '--key-file', keyFile];
    if (options.allowEmpty) verifyArgs.push('--allow-empty');
    const verified = runSnapshot('verify', verifyArgs);
    const verifiedCounts = parseCounts(verified, 'SNAPSHOT_VERIFY_PASS');
    if (JSON.stringify(verifiedCounts) !== JSON.stringify(counts)) {
      throw fail('verified counts differ from created counts');
    }

    if (totalRecords(counts) === 0 && !options.allowEmpty) {
      // Defensive: the snapshot script already refuses this, but a future change
      // there must not silently turn an empty archive into a green backup.
      throw fail('empty runtime produced zero records and --allow-empty was not given');
    }

    const bytes = fs.readFileSync(file);
    const stat = fs.statSync(file);
    if ((stat.mode & 0o077) !== 0) throw fail('archive permissions are not 0600');

    const manifest = readManifest(outDir);
    const previous = manifest.entries.length ? manifest.entries[manifest.entries.length - 1] : null;
    manifest.version = MANIFEST_VERSION;
    manifest.entries.push({
      file: path.basename(file),
      label,
      createdAt: now,
      bytes: stat.size,
      sha256: sha256(bytes),
      counts,
    });
    writeManifestAtomic(outDir, manifest);

    // A populated runtime collapsing to zero is the one count signal that is
    // unambiguous. Anything else can legitimately change as work is done.
    if (previous && totalRecords(previous.counts) > 0 && totalRecords(counts) === 0) {
      emitAlert({
        event: 'backup_record_count_collapsed',
        severity: 'critical',
        service: 'salesos-grants',
        previous: previous.counts,
        current: counts,
        file: path.basename(file),
        at: startedAt,
      }, options.alertCommand);
    }

    console.log(`BACKUP_PASS ${JSON.stringify({
      file: path.basename(file),
      label,
      bytes: stat.size,
      sha256: sha256(bytes),
      counts,
    })}`);
  } catch (error) {
    const reason = error && error.message ? error.message : String(error);
    console.error(`BACKUP_FAIL: ${reason}`);
    emitAlert({
      event: 'backup_failed',
      severity: 'critical',
      service: 'salesos-grants',
      label,
      reason,
      runtimeDir,
      outDir,
      startedAt,
      at: new Date().toISOString(),
    }, options.alertCommand);
    process.exitCode = 1;
  }
}

module.exports = {
  MANIFEST_NAME,
  MANIFEST_VERSION,
  assertKeyIsReal,
  normalizeCounts,
  totalRecords,
  timestampSlug,
  parseCounts,
  readManifest,
};

if (require.main === module) main();
