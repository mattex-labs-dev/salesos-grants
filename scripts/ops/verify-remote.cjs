#!/usr/bin/env node
'use strict';
/**
 * Off-host archive verification — the second half of the 2026-10-23 incident
 * repair (issue #6).
 *
 * The failing timer enumerated remote archives, then compared their SHA-256.
 * Because the enumeration concatenated two filenames into one path, the
 * comparison had no valid file and the unit exited 1. Nothing was verified, yet
 * earlier runs of the *previous* implementation printed a PASS for a 118-byte
 * archive that contained no state at all.
 *
 * This verifier makes "the archive is good" a fact with three independent legs:
 *
 *   1. the enumeration is parsed by the tested validator (concatenation,
 *      traversal, control characters and duplicates are rejected, not repaired);
 *   2. every listed archive must have a manifest entry whose recorded size and
 *      SHA-256 match the bytes on disk — a truncated or swapped file fails even
 *      if it still decrypts;
 *   3. every archive must authenticate and describe populated state (AES-GCM
 *      tag, product schema and record counts), so a structurally valid archive
 *      containing zero records cannot pass unless explicitly allowed.
 *
 * Usage:
 *   node scripts/ops/verify-remote.cjs \
 *     --list-nul REMOTE_LIST_FILE \
 *     --out-dir /secure/grants-snapshots \
 *     --key-file /secure/grants-keyring/snapshot.key \
 *     [--expect-min-records N] [--allow-empty] [--alert-command CMD]
 *
 * `--list-nul` is the NUL-delimited output of the remote enumerator
 * (`find <dir> -maxdepth 1 -name '*.enc.json' -print0`). It is read as a file
 * precisely so that no shell step can re-concatenate the records.
 *
 * Exit codes: 0 = every listed archive verified; 1 = verification failed; 2 = usage error.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { parseEnumeration, resolveInside, truncate } = require('./remote-enumeration.cjs');
const { MANIFEST_NAME, readManifest, parseCounts, totalRecords } = require('./backup-run.cjs');

const SNAPSHOT = path.join(__dirname, '..', 'runtime-snapshot.cjs');

function fail(message) {
  const error = new Error(message);
  error.isUsage = false;
  return error;
}

function parseArgs(argv) {
  const options = { allowEmpty: false };
  const take = (name, index) => {
    const value = argv[index];
    if (!value) throw fail(`${name} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--list-nul') options.listNul = take(arg, ++i);
    else if (arg === '--out-dir') options.outDir = take(arg, ++i);
    else if (arg === '--key-file') options.keyFile = take(arg, ++i);
    else if (arg === '--expect-min-records') options.expectMinRecords = Number(take(arg, ++i));
    else if (arg === '--alert-command') options.alertCommand = take(arg, ++i);
    else if (arg === '--allow-empty') options.allowEmpty = true;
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

function verifyOne(name, outDir, keyFile, options, manifestEntry) {
  const file = resolveInside(outDir, name);
  if (!fs.existsSync(file)) throw fail(`listed archive is missing on disk: ${name}`);

  const stat = fs.statSync(file);
  if (!stat.isFile()) throw fail(`listed archive is not a regular file: ${name}`);
  if ((stat.mode & 0o077) !== 0) throw fail(`archive permissions are not 0600: ${name}`);

  if (!manifestEntry) throw fail(`no manifest entry for ${name} — cannot prove freshness or size`);
  const bytes = fs.readFileSync(file);
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  if (manifestEntry.sha256 !== digest) throw fail(`SHA-256 mismatch for ${name} (archive altered since backup)`);
  if (manifestEntry.bytes !== stat.size) throw fail(`size mismatch for ${name} (manifest ${manifestEntry.bytes}, actual ${stat.size})`);

  const args = ['--file', file, '--key-file', keyFile];
  if (options.allowEmpty) args.push('--allow-empty');
  const result = spawnSync(process.execPath, [SNAPSHOT, 'verify', ...args], { encoding: 'utf8' });
  const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
  if (result.status !== 0) {
    throw fail(`authenticated verification failed for ${name}: ${(output.split('\n')[0] || '').trim()}`);
  }
  const counts = parseCounts(output, 'SNAPSHOT_VERIFY_PASS');

  if (Number.isInteger(options.expectMinRecords) && totalRecords(counts) < options.expectMinRecords) {
    throw fail(`${name} holds ${totalRecords(counts)} record(s), below the required minimum of ${options.expectMinRecords}`);
  }
  if (!options.allowEmpty && totalRecords(counts) === 0) {
    // The 118-byte incident in one line: a readable archive with no state is not
    // evidence that customer data is recoverable.
    throw fail(`${name} verifies but contains zero records (directory-only/empty backup)`);
  }
  return { file: name, bytes: stat.size, sha256: digest, counts };
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`VERIFY_REMOTE_FAIL: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log('usage: verify-remote.cjs --list-nul LIST --out-dir DIR --key-file KEY [--expect-min-records N] [--allow-empty] [--alert-command CMD]');
    return;
  }
  const missing = ['listNul', 'outDir', 'keyFile'].filter((key) => !options[key]);
  if (missing.length) {
    console.error(`VERIFY_REMOTE_FAIL: missing required option(s): ${missing.join(', ')}`);
    process.exitCode = 2;
    return;
  }

  const outDir = path.resolve(options.outDir);
  try {
    const list = fs.readFileSync(options.listNul);
    const enumeration = parseEnumeration(list, { suffixes: ['.enc.json'] });

    if (enumeration.rejected.length) {
      const first = enumeration.rejected[0];
      throw fail(`enumeration rejected the list (${first.reason}: ${first.name})`);
    }
    if (enumeration.files.length === 0) {
      throw fail('enumeration is empty — no archive is not a successful verification');
    }

    const manifest = readManifest(outDir);
    const byName = new Map(manifest.entries.map((entry) => [entry.file, entry]));
    const verified = [];
    for (const name of enumeration.files) {
      verified.push(verifyOne(name, outDir, path.resolve(options.keyFile), options, byName.get(name)));
    }

    console.log(`VERIFY_REMOTE_PASS ${JSON.stringify({
      delimiter: enumeration.delimiter,
      count: verified.length,
      archives: verified.map((entry) => ({ file: entry.file, bytes: entry.bytes, records: totalRecords(entry.counts) })),
    })}`);
  } catch (error) {
    const reason = error && error.message ? error.message : String(error);
    console.error(`VERIFY_REMOTE_FAIL: ${truncate(reason)}`);
    emitAlert({
      event: 'backup_verification_failed',
      severity: 'critical',
      service: 'salesos-grants',
      reason,
      manifest: MANIFEST_NAME,
      outDir,
      at: new Date().toISOString(),
    }, options.alertCommand);
    process.exitCode = 1;
  }
}

module.exports = { verifyOne };

if (require.main === module) main();
