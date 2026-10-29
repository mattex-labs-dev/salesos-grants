import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { validateName, parseEnumeration } = require('../scripts/ops/remote-enumeration.cjs');
const script = fileURLToPath(new URL('../scripts/ops/remote-enumeration.cjs', import.meta.url));

/**
 * These tests exist because of the 2026-10-23 backup incident (issue #6): the
 * off-host timer concatenated two filenames into one path, so SHA-256 retrieval
 * had no valid file, the unit exited 1, and earlier runs still reported PASS for
 * a 118-byte archive with no state. The enumerator was untested source-less
 * shell, which is how that survived.
 */

test('T-ENUM-1: a concatenated pair of archive names is rejected (the incident signature)', () => {
  const concatenated = 'grants-runtime-20261021.tar.gzgrants-runtime-20261022.tar.gz';
  assert.match(String(validateName(concatenated)), /concatenated/);
});

test('T-ENUM-2: the concatenation is caught for the encrypted suffix too', () => {
  assert.match(
    String(validateName('grants-runtime-2026-10-21.enc.jsongrants-runtime-2026-10-22.enc.json')),
    /concatenated/,
  );
});

test('T-ENUM-3: valid single names pass for every supported suffix', () => {
  assert.equal(validateName('grants-runtime-2026-10-22.enc.json'), null);
  assert.equal(validateName('grants-runtime-20261022.tar.gz'), null);
});

test('T-ENUM-4: traversal, separators, control characters, options and partials are rejected', () => {
  assert.match(String(validateName('../etc/passwd')), /traversal|separator/);
  assert.match(String(validateName('sub/dir/file.enc.json')), /separator/);
  assert.match(String(validateName('file.enc.json\nother.enc.json')), /control character/);
  assert.match(String(validateName('-rf.enc.json')), /leading dash/);
  assert.match(String(validateName('.grants-snapshot-partial-123-abc')), /partial/);
  assert.match(String(validateName('notes.txt')), /suffix/);
  assert.match(String(validateName('')), /empty/);
});

test('T-ENUM-5: a name longer than a filesystem allows is rejected', () => {
  assert.match(String(validateName(`${'a'.repeat(300)}.enc.json`)), /longer than/);
});

test('T-ENUM-6: NUL-delimited input handles filenames containing spaces', () => {
  const buffer = Buffer.from('grants runtime one.enc.json\0grants-runtime-two.enc.json\0', 'utf8');
  const result = parseEnumeration(buffer);
  assert.equal(result.ok, true);
  assert.equal(result.delimiter, 'nul');
  assert.deepEqual(result.files, ['grants runtime one.enc.json', 'grants-runtime-two.enc.json']);
});

test('T-ENUM-7: newline-delimited legacy output is accepted but flagged, and still rejects concatenation', () => {
  const result = parseEnumeration(Buffer.from('a-1.enc.json\nb-2.enc.json\n', 'utf8'));
  assert.equal(result.ok, true);
  assert.equal(result.delimiter, 'newline');
  assert.deepEqual(result.files, ['a-1.enc.json', 'b-2.enc.json']);

  const bad = parseEnumeration(Buffer.from('a-1.enc.jsonb-2.enc.json\n', 'utf8'));
  assert.equal(bad.ok, false);
  assert.equal(bad.files.length, 0);
  assert.match(bad.rejected[0].reason, /concatenated/);
});

test('T-ENUM-8: an empty list is not a successful enumeration', () => {
  const result = parseEnumeration(Buffer.alloc(0));
  assert.equal(result.ok, false);
  assert.deepEqual(result.files, []);
});

test('T-ENUM-9: duplicates fail closed rather than silently collapsing', () => {
  const result = parseEnumeration(Buffer.from('same.enc.json\0same.enc.json\0', 'utf8'));
  assert.equal(result.ok, false);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].reason, 'duplicate record');
});

test('T-ENUM-10: CLI exits 1 and names the reason when the list is unsafe', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enum-cli-'));
  try {
    const listFile = path.join(dir, 'list.nul');
    fs.writeFileSync(listFile, Buffer.from('good-1.enc.json\0bad-x.enc.jsonbad-y.enc.json\0', 'utf8'));
    const result = spawnSync(process.execPath, [script, '--file', listFile], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ENUMERATION_REJECT: two archive suffixes/);
    const payload = JSON.parse(result.stdout.trim());
    assert.equal(payload.ok, false);
    assert.equal(payload.rejected.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-ENUM-11: CLI exits 0 for a safe list and reports the delimiter used', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enum-cli-ok-'));
  try {
    const listFile = path.join(dir, 'list.nul');
    fs.writeFileSync(listFile, Buffer.from('good-1.enc.json\0good-2.enc.json\0', 'utf8'));
    const result = spawnSync(process.execPath, [script, '--file', listFile], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout.trim());
    assert.equal(payload.ok, true);
    assert.equal(payload.delimiter, 'nul');
    assert.equal(payload.count, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-ENUM-12: resolveInside keeps a name inside the archive directory', () => {
  const { resolveInside } = require('../scripts/ops/remote-enumeration.cjs');
  const dir = path.join(os.tmpdir(), 'archive-dir');
  assert.equal(resolveInside(dir, 'good.enc.json'), path.join(dir, 'good.enc.json'));
  // Defence in depth: validation rejects separators, but the resolver must not
  // silently follow one if a caller ever passes an unvalidated name.
  assert.throws(() => resolveInside(dir, '../escape.enc.json'), /outside the archive directory/);
});

test('T-ENUM-13: --suffix can be narrowed to the encrypted format only', () => {
  const buffer = Buffer.from('a.enc.json\0b.tar.gz\0', 'utf8');
  const result = parseEnumeration(buffer, { suffixes: ['.enc.json'] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.files, ['a.enc.json']);
  assert.match(result.rejected[0].reason, /suffix/);
});

test('T-ENUM-14: help and unknown options are distinguishable', () => {
  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /usage:/);

  const unknown = spawnSync(process.execPath, [script, '--nope'], { encoding: 'utf8' });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /ENUMERATION_FAIL: unknown option/);
});

test('T-ENUM-15: an unreadable list file fails closed', () => {
  const result = spawnSync(process.execPath, [script, '--file', '/nonexistent/list.nul'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot read enumeration/);
});
