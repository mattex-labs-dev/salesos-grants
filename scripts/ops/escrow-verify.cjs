#!/usr/bin/env node
'use strict';
/**
 * Escrow verification.
 *
 * `G-T10` asks for the encryption key to be escrowed with two custodians. Every
 * escrow ceremony I have seen "completes" by writing a key to two USB sticks and
 * recording that it was done. That proves possession, not recoverability: a copy
 * can be truncated, encrypted at rest with a forgotten passphrase, or be the key
 * for a different environment, and nobody finds out until the day it is needed.
 *
 * So "escrowed" here means *demonstrated*: this script takes one custodian's copy
 * of the key, from wherever it actually lives, and uses it to open an archive that
 * was produced by the *other* copy. If the plaintext and the manifest's SHA-256
 * match, the custodian holds a working key. If not, the escrow is a rumour.
 *
 * Usage:
 *   node scripts/ops/escrow-verify.cjs \
 *     --custodian alice \
 *     --key-file /mnt/escrow-alice/snapshot.key \
 *     --archive  /secure/grants-snapshots/grants-runtime-<stamp>.enc.json \
 *     --out-dir  /secure/grants-snapshots
 *
 * Exit codes: 0 = this custodian's key really opens the archive; 1 = it does not;
 * 2 = usage error.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { MANIFEST_NAME, readManifest } = require('./backup-run.cjs');

function usage(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

function parseArgs(argv) {
  const options = { custodian: undefined, keyFile: undefined, archive: undefined, outDir: undefined, drill: false };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) throw usage(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--custodian') options.custodian = take(arg, ++i);
    else if (arg === '--key-file') options.keyFile = take(arg, ++i);
    else if (arg === '--archive') options.archive = take(arg, ++i);
    else if (arg === '--out-dir') options.outDir = take(arg, ++i);
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw usage(`unknown option ${arg}`);
  }
  return options;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`ESCROW_USAGE: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write('usage: escrow-verify.cjs --custodian NAME --key-file KEY --archive FILE --out-dir DIR\n');
    return 0;
  }

  const missing = ['custodian', 'keyFile', 'archive', 'outDir'].filter((key) => !options[key]);
  if (missing.length) {
    process.stderr.write(`ESCROW_USAGE: missing required option(s): ${missing.join(', ')}\n`);
    return 2;
  }

  const fail = (reason) => {
    process.stderr.write(`ESCROW_VERIFY_FAIL custodian=${options.custodian} ${reason}\n`);
    return 1;
  };

  // 1. The custodian's key must exist, be private, and be a real key.
  let keyStat;
  try {
    keyStat = fs.statSync(options.keyFile);
  } catch {
    return fail(`key not readable at ${options.keyFile}`);
  }
  if (!keyStat.isFile()) return fail(`${options.keyFile} is not a regular file`);
  if (keyStat.size !== 32) return fail(`key is ${keyStat.size} bytes, expected 32 raw bytes`);
  const keyMode = keyStat.mode & 0o777;
  let keyFileForDecryption = options.keyFile;
  let tempKey = null;
  if (keyMode & 0o077) {
    // A perm-0644 copy on a USB stick still holds the right key. Failing the whole
    // ceremony on the mount's umask would report a *recoverability* problem that is
    // not one, and the operator's fix (chmod) would not change recoverability. So
    // the mode is reported, and the bytes are verified through a private copy that
    // is deleted immediately afterwards.
    process.stderr.write(`ESCROW_WARN custodian=${options.custodian} key mode ${keyMode.toString(8)} is not 0600\n`);
    tempKey = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), 'grants-escrow-'));
    const copy = path.join(tempKey, 'snapshot.key');
    fs.writeFileSync(copy, fs.readFileSync(options.keyFile), { mode: 0o600 });
    keyFileForDecryption = copy;
  }

  // 2. The archive must be one this environment actually recorded.
  let manifest;
  try {
    manifest = readManifest(options.outDir);
  } catch (error) {
    return fail(`cannot read manifest: ${error.message}`);
  }
  const name = path.basename(options.archive);
  const entry = (manifest.entries || []).find((e) => e.file === name);
  if (!entry) return fail(`${name} is not in ${path.join(options.outDir, MANIFEST_NAME)}`);

  // 3. Bytes on disk must still match what the manifest recorded, so a "pass"
  //    cannot be achieved against an archive that has been altered since.
  let actualSha;
  try {
    actualSha = sha256File(options.archive);
  } catch (error) {
    return fail(`cannot read archive: ${error.message}`);
  }
  if (actualSha !== entry.sha256) return fail(`${name} sha256 does not match the manifest`);

  // 4. The real test: decrypt with the custodian's key.
  const snapshot = path.join(__dirname, '..', 'runtime-snapshot.cjs');
  let verified;
  try {
    verified = spawnSync(
      process.execPath,
      [snapshot, 'verify', '--file', options.archive, '--key-file', keyFileForDecryption],
      { encoding: 'utf8' },
    );
  } finally {
    if (tempKey) fs.rmSync(tempKey, { recursive: true, force: true });
  }
  if (verified.status !== 0) {
    const detail = (verified.stderr || verified.stdout || '').trim().split('\n').slice(-1)[0] || `exit ${verified.status}`;
    return fail(`custodian key did not open the archive: ${detail}`);
  }

  process.stdout.write(
    `ESCROW_VERIFY_PASS custodian=${options.custodian} archive=${name} records=${JSON.stringify(entry.counts || {})}\n`,
  );
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = { sha256File };
