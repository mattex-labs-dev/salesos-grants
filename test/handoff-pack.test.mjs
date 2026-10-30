import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPack, PACK_PATH } from '../scripts/ops/handoff-pack.mjs';
import { requiredContexts, HOST_EVIDENCE, ESCROW_FILE } from '../scripts/ops/blocker-status.mjs';
import { remoteSteps } from '../scripts/ops/close-blockers-remote.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/ops/handoff-pack.mjs', import.meta.url));

/**
 * The handoff pack is an instruction for an agent that cannot see this repository's
 * context. Every defect this cycle has been a sentence that drifted from the code, so
 * the pack is generated from the code and these tests assert the linkage in both
 * directions: the content must come from the source, and the committed file must match
 * what the source produces.
 */

const pack = buildPack();

// T-HP-1: if ci.yml gains a Node version or a timezone, the instruction must change.
test('T-HP-1 every required check context appears verbatim in the pack', () => {
  const contexts = requiredContexts();
  assert.equal(contexts.length, 6);
  for (const name of contexts) {
    assert.ok(pack.includes(`required_status_checks.contexts[]=${name}`), `missing context: ${name}`);
  }
});

test('T-HP-2 a widened matrix widens the instruction, not only the code', () => {
  const widened = buildPack({ contexts: [...requiredContexts(), 'build-test (24, UTC)'] });
  assert.ok(widened.includes('build-test (24, UTC)'));
  assert.ok(!pack.includes('build-test (24, UTC)'), 'the default pack must not invent a context');
});

// T-HP-3: the evidence contract is the part a reader will follow literally.
test('T-HP-3 every evidence file the checker requires is listed', () => {
  for (const item of HOST_EVIDENCE) {
    assert.ok(pack.includes(item.file), `missing evidence file: ${item.file}`);
  }
  assert.ok(pack.includes('host-runner-isolation.txt'), 'BL-014 evidence file missing');
  assert.ok(pack.includes('escrow-'), 'escrow artifacts missing');
});

// T-HP-4: the ceremony order is safety-relevant — drill before enable, verify before trust.
test('T-HP-4 the ceremony steps appear in execution order', () => {
  const steps = remoteSteps({ appDir: '/opt/salesos-grants', envFile: '/etc/salesos-grants/backup.env', install: true, runnerUser: '<runner-user>' })
    .filter((s) => !s.optional)
    .map((s) => s.id);
  let cursor = -1;
  for (const id of steps) {
    const at = pack.indexOf(`\`${id}\``);
    assert.ok(at > cursor, `step ${id} is missing or out of order`);
    cursor = at;
  }
  // The archive check must be documented after the backup that produces the archive.
  assert.ok(pack.indexOf('`archive-verify`') > pack.indexOf('`backup`'));
});

// T-HP-5: the instruction must name the acceptance test, or the reader has no finish line.
test('T-HP-5 the acceptance section names the checker and the expected verdict', () => {
  assert.ok(pack.includes('npm run blockers'));
  assert.ok(pack.includes('BLOCKERS_SOLVED'));
  assert.ok(pack.includes('npm run release:readiness'));
});

// T-HP-6b: the operator runs on another machine, so the pack must say how the evidence
// reaches main — otherwise a successful ceremony leaves BL-020 open because the checker
// reads the checkout it runs from.
test('T-HP-6b the pack closes the loop: evidence must be committed through the gate', () => {
  assert.match(pack, /git add docs\/evidence/);
  assert.match(pack, /npm run gate -- --pr/, 'the handoff must merge through the gate, not by pushing main');
  assert.match(pack, /git push origin main/, 'the pack must warn against pushing main directly');
  assert.match(pack, /hooks:install/);
});

// T-HP-6c: a reader who hits a failure needs to know which failure means what.
test('T-HP-6c common failures are mapped to their meaning', () => {
  for (const marker of ['HOST_PREFLIGHT_FAIL', 'RUNNER_ISOLATION_FAIL', 'BACKUP_FAIL', 'P-15']) {
    assert.ok(pack.includes(marker), `missing failure guidance: ${marker}`);
  }
});

// T-HP-6: the safety rules that this whole cycle has enforced must be in the handoff.
test('T-HP-6 the non-negotiables are stated, including not pasting secrets', () => {
  assert.match(pack, /Klistra aldrig in nycklar/);
  assert.match(pack, /--enable/);
  assert.match(pack, /runtimeWrites/);
  assert.ok(/force-pusha inte/i.test(pack), 'the no-force-push rule is missing');
});

// T-HP-7: a pack that tells an agent to paste a key would be worse than no pack.
test('T-HP-7 the pack contains no credential-shaped content', () => {
  assert.ok(!/(api[_-]?key|token|passphrase)\s*[:=]\s*\S{12,}/i.test(pack), 'looks like a credential assignment');
  assert.ok(!/BEGIN [A-Z ]*PRIVATE KEY/.test(pack));
  assert.ok(!/ghp_|github_pat_|sk-[A-Za-z0-9]{20,}/.test(pack));
});

// T-HP-8: the committed file must be the generated one. Drift here means the reader
// follows instructions the code no longer agrees with.
// T-HP-12: the escrow paragraph must state the rule the reader actually enforces.
// The reader once demanded a fixed `escrow-custodian-a/b` pair that no command in this
// repository writes, so a complete ceremony still reported BL-020 OPEN. The pack told
// the operator to use their own custodian names — correct, and ignored by the code.
// Whatever naming rule the reader applies has to be visible in the instruction.
test('T-HP-12 the pack states the escrow filename rule the reader enforces', () => {
  assert.match(pack, /escrow-<namn>\.txt/, 'the escrow artifact name is not stated');
  assert.match(pack, /custodian=<namn>/, 'the marker the reader matches is not stated');
  assert.match(
    pack,
    /Filnamnet måste\s+stämma med namnet inuti filen/,
    'the pack must say the filename has to match the custodian inside it',
  );
  // And the rule is real: the reader derives the custodian from the filename.
  assert.equal(ESCROW_FILE.exec('escrow-alice.txt')[1], 'alice');
});

test('T-HP-8 the committed pack matches the generator (no drift)', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 0, `${run.stderr}\nrun: npm run handoff`);
  assert.match(run.stdout, /HANDOFF_PASS/);
});

test('T-HP-9 --check detects a modified file and names the line', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-handoff-'));
  try {
    const target = path.join(dir, 'pack.md');
    const tampered = pack.replace('enforce_admins=true', 'enforce_admins=false');
    fs.writeFileSync(target, tampered);
    const run = spawnSync(process.execPath, [SCRIPT, '--check', '--file', target], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /HANDOFF_DRIFT/);
    assert.match(run.stderr, /enforce_admins=false/);
    assert.match(run.stderr, /npm run handoff/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-HP-10 a missing file is HANDOFF_MISSING, not a silent pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-handoff-'));
  try {
    const run = spawnSync(process.execPath, [SCRIPT, '--check', '--file', path.join(dir, 'absent.md')], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /HANDOFF_MISSING/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('T-HP-11 the pack is committed where the generator says it is', () => {
  assert.ok(fs.existsSync(PACK_PATH), 'docs/RESOLVE-BLOCKERS-GPT.md is not committed');
  assert.equal(fs.readFileSync(PACK_PATH, 'utf8'), pack);
});
