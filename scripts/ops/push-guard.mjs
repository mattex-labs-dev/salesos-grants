#!/usr/bin/env node
/**
 * Push guard — the part of "no direct pushes to main" that is actually enforceable
 * without GitHub branch protection.
 *
 * BL-003 records that the required-check half of merge safety needs a GitHub admin.
 * This file does not pretend to replace it. It enforces the one rule that lives
 * entirely on the developer's machine: `main` is reached by merging a pull request,
 * never by pushing to it. Installed with `npm run hooks:install`, which points
 * `core.hooksPath` at `scripts/githooks`.
 *
 * Honest scope: a hook is bypassed by `--no-verify` or by the GitHub web UI. It
 * catches the accident (a reflexive `git push origin main`), not a determined actor.
 *
 * Usage:
 *   node scripts/ops/push-guard.mjs --stdin      (hook mode: reads ref lines on stdin)
 *   node scripts/ops/push-guard.mjs --check <remote-ref> [<local-sha>]
 *
 * Exit codes: 0 = allowed; 1 = refused; 2 = usage error.
 */

const PROTECTED = ['refs/heads/main', 'refs/heads/master'];

/**
 * Pure decision function so the rule can be tested without a git remote.
 * `refs` entries: { localRef, localSha, remoteRef, remoteSha }.
 */
export function evaluatePush(refs, { protectedRefs = PROTECTED } = {}) {
  const protectedSet = new Set(protectedRefs);
  const reasons = [];

  for (const ref of refs) {
    if (!protectedSet.has(ref.remoteRef)) continue;

    const isDelete = !ref.localSha || /^0+$/.test(ref.localSha);
    if (isDelete) {
      reasons.push(`refusing to delete ${ref.remoteRef} from the remote`);
      continue;
    }
    reasons.push(
      `refusing to push ${ref.localRef} -> ${ref.remoteRef}: ${ref.remoteRef.replace('refs/heads/', '')} is merge-only`,
    );
  }

  return { allowed: reasons.length === 0, reasons };
}

function parseStdin(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [localRef, localSha, remoteRef, remoteSha] = line.split(/\s+/);
      return { localRef, localSha, remoteRef, remoteSha };
    });
}

async function main() {
  const argv = process.argv.slice(2);
  const stdinMode = argv.includes('--stdin');
  let refs;

  if (stdinMode) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    refs = parseStdin(Buffer.concat(chunks).toString('utf8'));
  } else if (argv[0] === '--check') {
    const remoteRef = argv[1];
    if (!remoteRef) {
      process.stderr.write('usage: push-guard.mjs --check <remote-ref> [<local-sha>]\n');
      return 2;
    }
    refs = [{ localRef: '(check)', localSha: argv[2] || '1'.repeat(40), remoteRef, remoteSha: '' }];
  } else {
    process.stderr.write('usage: push-guard.mjs --stdin | --check <remote-ref> [<local-sha>]\n');
    return 2;
  }

  const result = evaluatePush(refs);
  if (result.allowed) {
    process.stdout.write('PUSH_GUARD_ALLOW\n');
    return 0;
  }
  process.stderr.write('PUSH_GUARD_REFUSED\n');
  for (const reason of result.reasons) process.stderr.write(`  - ${reason}\n`);
  process.stderr.write(
    '  Open a pull request instead, then merge it with:\n' +
      '    npm run gate -- --pr <N> --merge\n' +
      '  (bypass deliberately with `git push --no-verify` only if you accept this)\n',
  );
  return 1;
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('push-guard.mjs');
if (invokedDirectly) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      process.stderr.write(`PUSH_GUARD_ERROR: ${error.message}\n`);
      process.exit(1);
    });
}
