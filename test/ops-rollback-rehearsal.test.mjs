import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { collectHostEvidence, evaluateReadiness, VERIFIED } from '../scripts/ops/release-readiness.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = path.join(ROOT, 'scripts/ops/rehearse-hel1-rollback.sh');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

/**
 * Create a lightweight release directory with its own `lib/` copy (because Node's
 * `__dirname` inside `lib/api/static.js` resolves symlinks before finding `../../web`)
 * and its own `web/` directory so `web/app.js` carries a distinct digest.
 */
function makeReleaseTree(parentDir, name, markerComment) {
  const dir = path.join(parentDir, name);
  fs.mkdirSync(path.join(dir, 'web'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'lib'), path.join(dir, 'lib'), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'data'), path.join(dir, 'data'), 'dir');
  fs.symlinkSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'), 'file');
  for (const entry of fs.readdirSync(path.join(ROOT, 'web'))) {
    const src = path.join(ROOT, 'web', entry);
    const dst = path.join(dir, 'web', entry);
    if (entry === 'app.js') {
      const body = fs.readFileSync(src, 'utf8');
      fs.writeFileSync(dst, `${body}\n// release=${markerComment}\n`);
    } else {
      fs.cpSync(src, dst, { recursive: true });
    }
  }
  return dir;
}

test('T-RB-1 --help documents CLI flags and non-root execution without --local fails closed', () => {
  const help = spawnSync('bash', [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /ROLLBACK_REHEARSAL_PASS/);

  const badOpt = spawnSync('bash', [SCRIPT, '--unknown'], { encoding: 'utf8' });
  assert.equal(badOpt.status, 2);

  if (typeof process.getuid === 'function' && process.getuid() !== 0) {
    const nonRoot = spawnSync('bash', [SCRIPT], { encoding: 'utf8' });
    assert.equal(nonRoot.status, 1);
    assert.match(nonRoot.stderr, /Run as root on HEL1/);
  }
});

test('T-RB-2 ambiguous rollback (identical web/app.js) is refused before starting a server', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-rb-same-'));
  try {
    const port = await freePort();
    const base = makeReleaseTree(tmp, 'v0.3.0-base', 'identical');
    const cand = makeReleaseTree(tmp, 'v0.3.1-cand', 'identical');
    const run = spawnSync('bash', [SCRIPT, '--local', '--port', String(port), base, cand], {
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: tmp, NODE_BIN: process.execPath },
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /rollback would be ambiguous/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('T-RB-3 baseline -> candidate -> rollback rehearsal passes end-to-end and satisfies R9', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grants-rb-e2e-'));
  try {
    const port = await freePort();
    const base = makeReleaseTree(tmp, 'v0.3.0-baseline', 'baseline-digest');
    const cand = makeReleaseTree(tmp, 'v0.3.1-candidate', 'candidate-digest');
    const run = spawnSync('bash', [SCRIPT, '--local', '--port', String(port), '--base', base, '--candidate', cand], {
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: tmp, NODE_BIN: process.execPath },
    });
    assert.equal(run.status, 0, `stderr:\n${run.stderr}\nstdout:\n${run.stdout}`);
    assert.match(run.stdout, /baseline PASS:/);
    assert.match(run.stdout, /candidate PASS:/);
    assert.match(run.stdout, /rollback PASS:/);
    assert.match(run.stdout, /^ROLLBACK_REHEARSAL_PASS base=v0\.3\.0-baseline candidate=v0\.3\.1-candidate$/m);

    // Ensure no temporary rehearsal directory leaked inside TMPDIR.
    const leaked = fs.readdirSync(tmp).filter((name) => name.startsWith('grants-rollback.'));
    assert.deepEqual(leaked, []);

    // Verify the exact stdout satisfies collectHostEvidence() -> evaluateReadiness() for gate R9.
    const evDir = path.join(tmp, 'evidence');
    fs.mkdirSync(evDir);
    fs.writeFileSync(path.join(evDir, 'host-rollback.txt'), run.stdout);
    const hostEv = collectHostEvidence(evDir);
    const report = evaluateReadiness({
      sha: 'a'.repeat(40),
      network: false,
      verify: { green: true, detail: 'ok' },
      ci: { expected: [], checkRuns: [] },
      branchProtection: { readable: true, required: ['x'] },
      image: { digest: 'sha256:abc' },
      drill: { passed: true, detail: 'ok' },
      alertProof: { host: 'ok' },
      escrow: { custodians: ['alice', 'bob'] },
      staging: { host: 'ok' },
      rollback: hostEv.rollback,
      version: { packageVersion: '0.3.0', changelogHasUnreleased: true, tagMatchesVersion: false },
    });
    assert.equal(report.gates.find((g) => g.id === 'R9').status, VERIFIED);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
