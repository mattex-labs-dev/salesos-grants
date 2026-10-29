#!/usr/bin/env node
'use strict';
/**
 * Remote filename enumeration — the repair for the 2026-10-23 backup incident
 * (issue #6).
 *
 * Root cause of that incident: the off-host timer built a remote `find -printf`
 * command through an SSH/shell layer, two adjacent filename records were
 * concatenated into a single path
 *
 *     ...20261021...tar.gzgrants-runtime-20261022...tar.gz
 *
 * so the following SHA-256 retrieval had no valid file, the timer exited 1, and
 * the archive was never verified. The enumeration lived outside source control
 * and had no test, which is how it stayed broken.
 *
 * This module is the source-controlled, tested replacement. Two independent
 * defences, because either one alone would have missed the bug:
 *
 *  1. NUL-delimited input (`find -print0`). A NUL byte cannot occur in a POSIX
 *     filename, so records cannot silently merge the way newline-joined output
 *     can. A newline-delimited list is accepted only when every line validates.
 *  2. Per-name validation. After splitting, every token must be a single plain
 *     filename with exactly one archive suffix. A token carrying two suffixes,
 *     a newline, a path separator, a traversal segment, a control character or
 *     an implausible length is REJECTED, not repaired.
 *
 * Fail closed: one rejected entry fails the whole enumeration. A backup that
 * cannot be enumerated is not a backup.
 *
 * CLI (the timer uses this, never an inline shell pipeline):
 *   node scripts/ops/remote-enumeration.cjs [--suffix .enc.json] [--file LIST]
 *   # LIST is NUL-delimited (find -print0); omit --file to read stdin.
 *   # Prints JSON {ok, count, files[], rejected[]}; exit 1 if anything was rejected.
 */
const fs = require('fs');
const path = require('path');

const DEFAULT_SUFFIXES = ['.enc.json', '.tar.gz'];
const MAX_NAME_BYTES = 255;

/** Control characters other than none are never valid in an operator-supplied name. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Validate one filename token. Returns null when acceptable, otherwise a
 * human-readable reason. Deliberately strict: this runs on names that will be
 * interpolated into a remote command and a SHA-256 comparison.
 */
function validateName(name, suffixes = DEFAULT_SUFFIXES) {
  if (typeof name !== 'string') return 'not a string';
  if (name === '') return 'empty record';
  if (CONTROL_CHARS.test(name)) return 'control character (newline, NUL or similar)';
  if (name.includes('/') || name.includes('\\')) return 'path separator (expected a bare filename)';
  if (name === '.' || name === '..' || name.startsWith('..')) return 'traversal segment';
  if (Buffer.byteLength(name, 'utf8') > MAX_NAME_BYTES) return 'name longer than a filename can be';
  if (name.startsWith('.grants-snapshot-partial-')) return 'incomplete partial snapshot, never a backup';
  if (name.startsWith('-')) return 'leading dash would be parsed as an option';

  const hits = suffixes.filter((suffix) => name.endsWith(suffix));
  if (hits.length === 0) return `no known archive suffix (${suffixes.join(', ')})`;
  // The concatenation signature: two archive suffixes in one token. A single
  // legitimate name can only end with one of them.
  const occurrences = suffixes.reduce((total, suffix) => total + countOccurrences(name, suffix), 0);
  if (occurrences > 1) return 'two archive suffixes in one record (concatenated filenames)';
  return null;
}

function countOccurrences(haystack, needle) {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/**
 * Parse enumerator output into validated filenames.
 *
 * Prefers NUL delimiting. If the payload contains no NUL it is treated as
 * newline-delimited legacy output — accepted only because per-name validation
 * still catches a concatenation, and the result records `delimiter: 'newline'`
 * so callers can insist on the safer form.
 */
function parseEnumeration(buffer, options = {}) {
  const suffixes = options.suffixes || DEFAULT_SUFFIXES;
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(String(buffer ?? ''), 'utf8');

  const delimiter = buffer.includes(0) ? 'nul' : 'newline';
  const rawRecords = delimiter === 'nul'
    ? splitOnce(buffer, 0)
    : splitOnce(buffer, 0x0a);

  const files = [];
  const rejected = [];
  const seen = new Set();

  for (const raw of rawRecords) {
    let name = raw.toString('utf8');
    // A single trailing newline on newline-delimited output is a record
    // separator, not part of the name. Interior newlines stay and are rejected.
    if (delimiter === 'newline' && name.endsWith('\r')) name = name.slice(0, -1);
    if (name === '') continue; // trailing delimiter produces one empty record
    const reason = validateName(name, suffixes);
    if (reason) {
      rejected.push({ name: truncate(name), reason });
      continue;
    }
    if (seen.has(name)) {
      rejected.push({ name: truncate(name), reason: 'duplicate record' });
      continue;
    }
    seen.add(name);
    files.push(name);
  }

  files.sort();
  return {
    ok: rejected.length === 0 && files.length > 0,
    delimiter,
    count: files.length,
    files,
    rejected,
  };
}

function splitOnce(buffer, byte) {
  const out = [];
  let start = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    if (buffer[i] === byte) {
      out.push(buffer.subarray(start, i));
      start = i + 1;
    }
  }
  out.push(buffer.subarray(start));
  return out;
}

function truncate(text) {
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

/**
 * Resolve an enumerated filename inside a directory, refusing anything that
 * would escape it. Defence in depth: validateName already forbids separators.
 */
function resolveInside(dir, name) {
  const resolved = path.resolve(dir, name);
  const base = path.resolve(dir);
  if (resolved !== path.join(base, path.basename(name))) {
    throw new Error(`refusing to resolve outside the archive directory: ${truncate(name)}`);
  }
  return resolved;
}

function parseArgs(argv) {
  const options = { suffixes: undefined, file: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--suffix') {
      const value = argv[++i];
      if (!value) throw new Error('--suffix requires a value');
      options.suffixes = (options.suffixes || []).concat(value);
    } else if (arg === '--file') {
      options.file = argv[++i];
      if (!options.file) throw new Error('--file requires a value');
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
    console.error(`ENUMERATION_FAIL: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log('usage: remote-enumeration.cjs [--suffix .enc.json] [--file NUL_DELIMITED_LIST]');
    return;
  }
  let buffer;
  try {
    buffer = options.file ? fs.readFileSync(options.file) : fs.readFileSync(0);
  } catch (error) {
    console.error(`ENUMERATION_FAIL: cannot read enumeration: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  const result = parseEnumeration(buffer, { suffixes: options.suffixes });
  console.log(JSON.stringify(result));
  if (!result.ok) {
    for (const entry of result.rejected) console.error(`ENUMERATION_REJECT: ${entry.reason}: ${entry.name}`);
    process.exitCode = 1;
  }
}

module.exports = { DEFAULT_SUFFIXES, validateName, parseEnumeration, resolveInside, truncate };

if (require.main === module) main();
