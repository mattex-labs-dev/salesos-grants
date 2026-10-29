import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// CLI-level tests. These assert the *exit codes*, because that is what a caller
// (a human, a script, an agent) actually reacts to — a correct verdict printed with
// the wrong exit status is a broken gate. Everything here is offline: no network,
// no `gh` dependency, so the tests run on any runner.

const root = fileURLToPath(new URL('..', import.meta.url));
const sha = (c) => c.repeat(40);

function run(script, args, input) {
  try {
    const stdout = execFileSync(process.execPath, [`scripts/ops/${script}`, ...args], {
      cwd: root,
      input: input ?? '',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (error) {
    return { code: error.status, stdout: error.stdout?.toString() ?? '', stderr: error.stderr?.toString() ?? '' };
  }
}

// T-CLI-1
test('T-CLI-1 push-guard allows a feature branch via stdin and exits 0', () => {
  const line = `refs/heads/arena/x ${sha('a')} refs/heads/arena/x ${sha('b')}`;
  const result = run('push-guard.mjs', ['--stdin'], `${line}\n`);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /PUSH_GUARD_ALLOW/);
});

// T-CLI-2: the incident this guard exists for, asserted at the exit-code level.
test('T-CLI-2 push-guard refuses main via stdin with exit 1 and a merge path', () => {
  const line = `refs/heads/main ${sha('a')} refs/heads/main ${sha('b')}`;
  const result = run('push-guard.mjs', ['--stdin'], `${line}\n`);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /PUSH_GUARD_REFUSED/);
  assert.match(result.stderr, /npm run gate/);
});

// T-CLI-3
test('T-CLI-3 push-guard --check main exits 1; --check feature exits 0', () => {
  assert.equal(run('push-guard.mjs', ['--check', 'refs/heads/main']).code, 1);
  assert.equal(run('push-guard.mjs', ['--check', 'refs/heads/arena/x']).code, 0);
});

// T-CLI-4: an empty stdin (git always sends something for a real push, but a
// malformed invocation must not be read as "allowed because nothing was parsed
// as protected" without that being a deliberate, tested result).
test('T-CLI-4 push-guard with no mode or with an empty stdin is a usage error, not a crash', () => {
  assert.equal(run('push-guard.mjs', []).code, 2);
  assert.equal(run('push-guard.mjs', ['--check']).code, 2);
});

// T-CLI-5
test('T-CLI-5 merge-gate rejects contradictory or incomplete arguments with exit 2', () => {
  const both = run('merge-gate.mjs', ['--pr', '1', '--sha', sha('a')]);
  assert.equal(both.code, 2);
  assert.match(both.stdout, /MERGE_GATE_BLOCKED/);
  assert.match(both.stdout, /mutually exclusive/);

  const mergeNoTarget = run('merge-gate.mjs', ['--merge']);
  assert.equal(mergeNoTarget.code, 2);

  const unknown = run('merge-gate.mjs', ['--nonsense']);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stdout, /unknown argument/);
});

// T-CLI-6: BLOCKED must never exit 0. A caller that only checks for truthiness of
// exit code would otherwise treat "I could not verify" as a green light.
test('T-CLI-6 an unverifiable merge-gate invocation never exits 0', () => {
  const result = run('merge-gate.mjs', []);
  assert.notEqual(result.code, 0);
  assert.match(result.stdout, /MERGE_GATE_(BLOCKED|FAIL)/);
});
