#!/usr/bin/env node
/**
 * Dependency-free repository lint gate.
 *
 * TypeScript correctness belongs to `npm run typecheck`; this gate covers the
 * source invariants that are easy to regress without a formatter/ESLint stack:
 * browser markup must remain CSP-compatible, the hand-authored console must
 * parse, catalog JSON must remain syntactically valid, and no tracked file may
 * carry a credential. Keeping this small
 * is intentional: the package has no runtime dependencies and the checks run in
 * CI before the expensive test matrix.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Supply-chain check (CI-002): every third-party / GitHub Action in a workflow file
 * must be pinned to a full 40-hex commit SHA (`owner/repo@<40-hex>`), never a moving
 * tag (`@v4`, `@main`), especially because workflows execute on a self-hosted runner.
 * Local composite actions (`./...`) and `docker://...@sha256:...` are permitted.
 */
export function findUnpinnedWorkflowActions(source) {
  const unpinned = [];
  const lines = source.split('\n');
  lines.forEach((raw, index) => {
    const stripped = raw.replace(/#.*$/, '').trim();
    if (!stripped) return;
    const match = /^(?:-\s+)?uses:\s*['"]?([^\s'"]+)['"]?\s*$/.exec(stripped);
    if (!match) return;
    const ref = match[1];
    if (ref.startsWith('./')) return;
    if (/^docker:\/\/.+@sha256:[0-9a-f]{64}$/i.test(ref)) return;
    if (/^[^@\s]+@[0-9a-f]{40}$/i.test(ref)) return;
    unpinned.push({ line: index + 1, ref });
  });
  return unpinned;
}

function runLint() {
  const root = process.cwd();
  const failures = [];

  function read(file) {
    return fs.readFileSync(path.join(root, file), 'utf8');
  }

  function walk(dir) {
    const result = [];
    if (!fs.existsSync(path.join(root, dir))) return result;
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const relative = path.join(dir, entry.name);
      if (entry.isDirectory()) result.push(...walk(relative));
      else result.push(relative);
    }
    return result;
  }

  const webFiles = walk('web').filter((file) => /\.(html?|js)$/.test(file));
  for (const file of webFiles) {
    const source = read(file);
    if (/\sstyle\s*=\s*['"]|<style\b/i.test(source)) {
      failures.push(`${file}: inline styling is forbidden; use web/styles.css`);
    }
    if (/\son[a-z]+\s*=\s*['"]/i.test(source)) {
      failures.push(`${file}: inline event handlers are forbidden`);
    }
  }

  const workflowFiles = walk('.github/workflows').filter((entry) => /\.ya?ml$/.test(entry));
  for (const file of workflowFiles) {
    for (const item of findUnpinnedWorkflowActions(read(file))) {
      failures.push(`${file}:${item.line}: workflow action must be pinned to a 40-char commit SHA (${item.ref})`);
    }
  }

  const appCheck = spawnSync(process.execPath, ['--check', path.join(root, 'web/app.js')], { encoding: 'utf8' });
  if (appCheck.status !== 0) failures.push(`web/app.js: ${appCheck.stderr.trim() || 'syntax check failed'}`);

  for (const file of walk('data/grants').filter((entry) => entry.endsWith('.json'))) {
    try {
      JSON.parse(read(file));
    } catch (error) {
      failures.push(`${file}: invalid JSON (${error.message})`);
    }
  }

  /**
   * Secret scan over tracked files (CI-002).
   *
   * The repository has no SCA/secret gate, and the one credential-shaped value it
   * legitimately contains is the *name* `SALESOS_GRANTS_API_KEY` in docs and
   * examples. So the rules match credential **values**, not mentions: a private
   * key block, a provider token with its own fixed prefix, or an assignment where
   * a key/token/secret/password variable is given a long literal that is not an
   * obvious placeholder.
   *
   * Only files git tracks are scanned — build output, `node_modules` and a local
   * `.env` are not part of the repository and are already ignored.
   */
  const SECRET_RULES = [
    { name: 'private key block', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
    { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: 'GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
    { name: 'Slack token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/ },
    { name: 'OpenAI-style key', re: /\bsk-[A-Za-z0-9]{32,}\b/ },
    { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
    {
      name: 'hardcoded credential assignment',
      re: /(?:api[_-]?key|secret|token|password|passwd)["'\s]*[:=]\s*["'`]([^"'`\s$<>{}]{16,})["'`]/i,
      // A placeholder is documentation, not a leak. Keep this list narrow: the
      // point is to allow `replace-with-a-secret-...`, not to allow anything.
      allow: /^(?:replace|change|your|example|dummy|placeholder|test|sample|xxx|\.{3}|<|\$)/i,
    },
  ];

  function trackedFiles() {
    const listed = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
    if (listed.status !== 0) return [];
    return listed.stdout.split('\0').filter(Boolean);
  }

  const BINARY = /\.(png|jpe?g|gif|ico|webp|mp3|wav|woff2?|pdf|zip|gz)$/i;
  const secretScanSkip = new Set(['scripts/lint.mjs']); // these very patterns live here
  let scanned = 0;
  for (const file of trackedFiles()) {
    if (BINARY.test(file) || secretScanSkip.has(file)) continue;
    let source;
    try {
      source = read(file);
    } catch {
      continue; // unreadable/oversized entry: nothing to assert about it
    }
    scanned += 1;
    const lines = source.split('\n');
    for (const rule of SECRET_RULES) {
      lines.forEach((line, index) => {
        const match = rule.re.exec(line);
        if (!match) return;
        if (rule.allow && match[1] && rule.allow.test(match[1])) return;
        failures.push(`${file}:${index + 1}: possible committed credential (${rule.name})`);
      });
    }
  }

  if (failures.length) {
    console.error('lint failed:');
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(
      `lint passed (${webFiles.length} web files, ${workflowFiles.length} workflow files, `
      + `${walk('data/grants').filter((f) => f.endsWith('.json')).length} catalog files, `
      + `${scanned} tracked files scanned for credentials)`,
    );
  }
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) runLint();
