#!/usr/bin/env node
/**
 * Merge gate — a local substitute for branch protection.
 *
 * BL-003 ("required checks on main") has been open since the audit for a reason
 * that is not a bug: branch protection and repository rulesets are unavailable on
 * this plan, and the API returns 403 for `/branches/main/protection`. PR #11 was
 * merged 91 seconds after its CI went red, and nothing in the system objected.
 * That is the failure this file exists to make impossible without GitHub's help.
 *
 * The gap cannot be closed by configuration here, so it is closed by verification:
 * a merge is allowed only when every job that `ci.yml` defines for the PR's *own
 * current head commit* has completed successfully, checked immediately before the
 * merge. Anything unverifiable is BLOCKED — never a pass.
 *
 * What this does NOT do: it cannot stop a human using the GitHub web UI, and it
 * cannot stop someone who ignores it. It is a tripwire plus a single entry point,
 * not an enforced policy. That distinction is stated here and in docs/RELEASE-GATE.md
 * because a local gate that is believed to be a hard control is more dangerous
 * than no gate at all.
 *
 * Usage:
 *   node scripts/ops/merge-gate.mjs [--pr N | --sha SHA] [--merge] [--json]
 *
 * Exit codes:
 *   0 = PASS (every expected check green on the head commit)
 *   1 = FAIL (a check is red, missing, duplicated, or an unexpected job failed)
 *   2 = BLOCKED (could not verify: no evidence, stale SHA, API/auth failure, usage)
 */
import { execFileSync } from 'node:child_process';

const PASS = 'MERGE_GATE_PASS';
const FAIL = 'MERGE_GATE_FAIL';
const BLOCKED = 'MERGE_GATE_BLOCKED';

class UsageError extends Error {}
class BlockedError extends Error {}

/**
 * Derive the exact check-run names GitHub produces for a matrix job.
 *
 * Read from the workflow rather than hard-coded, so that adding a Node version or
 * a timezone to `ci.yml` widens the gate automatically instead of leaving the gate
 * quietly checking yesterday's matrix. `include`/`exclude` are rejected rather than
 * ignored: a partially understood matrix would produce expected names that do not
 * exist, and the gate would then fail open (report "missing" forever) or closed
 * (never pass) — both are worse than refusing to guess.
 */
export function expectedCheckNames(workflowText) {
  const jobMatch = workflowText.match(/^jobs:\s*\n\s{2}([A-Za-z0-9_-]+):/m);
  if (!jobMatch) throw new BlockedError('could not find a job id under jobs: in ci.yml');
  const jobId = jobMatch[1];

  // The matrix is found by indentation relative to its own key, not by a fixed
  // column: guessing "four spaces" failed the first time this was written, and a
  // gate that cannot parse its own workflow must say so rather than assume empty.
  const lines = workflowText.split('\n');
  const keyAt = lines.findIndex((l) => /^\s+matrix:\s*$/.test(l));
  if (keyAt === -1) throw new BlockedError(`could not find matrix: under job ${jobId}`);
  const indent = lines[keyAt].match(/^\s*/)[0].length;
  const body = [];
  for (let i = keyAt + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') { body.push(line); continue; }
    if (line.match(/^\s*/)[0].length <= indent) break;
    body.push(line);
  }
  const matrixBlock = body.join('\n');

  if (/^\s+(include|exclude):/m.test(matrixBlock)) {
    throw new BlockedError('matrix uses include/exclude; expected check names cannot be derived safely');
  }

  const axes = [];
  for (const line of matrixBlock.split('\n')) {
    const m = line.match(/^\s+([A-Za-z0-9_-]+):\s*\[(.*)\]\s*$/);
    if (!m) continue;
    const values = m[2]
      .split(',')
      .map((v) => v.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
    if (values.length) axes.push(values);
  }
  if (!axes.length) throw new BlockedError('no matrix axes found; cannot derive expected check names');

  let combos = [[]];
  for (const axis of axes) combos = combos.flatMap((prefix) => axis.map((v) => [...prefix, v]));
  return combos.map((combo) => `${jobId} (${combo.join(', ')})`);
}

/**
 * Pure verdict. `checkRuns` is the raw list from the GitHub check-runs API.
 *
 * Deliberate asymmetry: an unknown or unreadable state is BLOCKED, not FAIL.
 * "Red" is evidence of a problem; "cannot tell" is absence of evidence, and
 * absence of evidence must never be recorded as success.
 */
export function evaluateGate({ headSha, expectedNames, checkRuns }) {
  if (!headSha) return { verdict: BLOCKED, reasons: ['no head commit SHA supplied'] };
  if (!Array.isArray(checkRuns)) return { verdict: BLOCKED, reasons: ['check runs unavailable'] };

  const relevant = checkRuns.filter((r) => !r.head_sha || r.head_sha === headSha);
  const stale = checkRuns.filter((r) => r.head_sha && r.head_sha !== headSha);
  if (!relevant.length) {
    return { verdict: BLOCKED, reasons: [`no check runs reported for ${headSha.slice(0, 7)}`] };
  }

  const reasons = [];
  const byName = new Map();
  for (const run of relevant) {
    const name = run.name || '(unnamed)';
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(run);
  }

  for (const name of expectedNames) {
    const matches = byName.get(name) || [];
    if (matches.length === 0) {
      reasons.push(`missing check: ${name}`);
      continue;
    }
    if (matches.length > 1) {
      reasons.push(`duplicate check rows for ${name} (${matches.length}); cannot tell which counts`);
      continue;
    }
    const run = matches[0];
    if (run.status !== 'completed') {
      reasons.push(`not finished: ${name} (${run.status})`);
    } else if (run.conclusion !== 'success') {
      reasons.push(`not green: ${name} (${run.conclusion || 'no conclusion'})`);
    }
  }

  const expected = new Set(expectedNames);
  for (const [name, matches] of byName) {
    if (expected.has(name)) continue;
    for (const run of matches) {
      if (run.status === 'completed' && run.conclusion && run.conclusion !== 'success' && run.conclusion !== 'skipped') {
        reasons.push(`unexpected failing check: ${name} (${run.conclusion})`);
      }
    }
  }

  if (reasons.length) return { verdict: FAIL, reasons };
  if (stale.length) {
    return {
      verdict: BLOCKED,
      reasons: [`${stale.length} check run(s) belong to a different commit; evidence is stale`],
    };
  }
  return { verdict: PASS, reasons: [`all ${expectedNames.length} expected checks green on ${headSha.slice(0, 7)}`] };
}

function gh(args) {
  try {
    return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const detail = (error.stderr || error.message || '').toString().trim();
    throw new BlockedError(`gh ${args[0]} failed: ${detail.split('\n')[0] || 'unknown error'}`);
  }
}

function parseArgs(argv) {
  const opts = { pr: null, sha: null, merge: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--merge') opts.merge = true;
    else if (arg === '--pr') opts.pr = argv[++i];
    else if (arg === '--sha') opts.sha = argv[++i];
    else throw new UsageError(`unknown argument: ${arg}`);
  }
  if (opts.pr && opts.sha) throw new UsageError('--pr and --sha are mutually exclusive');
  if (opts.merge && !opts.pr && !opts.sha) throw new UsageError('--merge needs --pr N or --sha SHA');
  return opts;
}

async function readWorkflow() {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const here = path.dirname(new URL(import.meta.url).pathname);
  return fs.readFileSync(path.resolve(here, '../../.github/workflows/ci.yml'), 'utf8');
}

function fetchCheckRuns(repo, ref) {
  const raw = gh([
    'api',
    '-H',
    'Accept: application/vnd.github+json',
    `repos/${repo}/commits/${ref}/check-runs?per_page=100`,
  ]);
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed.check_runs) ? parsed.check_runs : null;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const repo = gh(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']).trim();

  let headSha = opts.sha;
  let pr = null;
  if (opts.pr) {
    pr = JSON.parse(gh(['pr', 'view', String(opts.pr), '--json', 'number,state,headRefOid,baseRefName']));
    if (pr.state !== 'OPEN') throw new BlockedError(`PR #${pr.number} is ${pr.state}; nothing to gate`);
    headSha = pr.headRefOid;
  }
  if (!headSha) throw new UsageError('could not determine a head commit SHA');

  const expectedNames = expectedCheckNames(await readWorkflow());
  const checkRuns = fetchCheckRuns(repo, headSha);
  if (checkRuns === null) throw new BlockedError('check-runs response had no check_runs array');

  const result = evaluateGate({ headSha, expectedNames, checkRuns });
  const payload = {
    repo,
    pr: pr ? pr.number : null,
    base: pr ? pr.baseRefName : null,
    head: headSha,
    expected: expectedNames,
    checked: checkRuns.length,
    verdict: result.verdict,
    reasons: result.reasons,
  };

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  } else {
    process.stdout.write(`${result.verdict} ${repo}${pr ? ` #${pr.number}` : ''} head=${headSha.slice(0, 7)}\n`);
    process.stdout.write(`  expected: ${expectedNames.length} checks from ci.yml\n`);
    for (const reason of result.reasons) process.stdout.write(`  - ${reason}\n`);
  }

  if (result.verdict !== PASS) return result.verdict === FAIL ? 1 : 2;

  if (opts.merge) {
    if (!pr) throw new UsageError('--merge needs --pr N');
    gh(['pr', 'merge', String(pr.number), '--merge']);
    process.stdout.write(`MERGED #${pr.number} at ${headSha.slice(0, 7)}\n`);
  }
  return 0;
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('merge-gate.mjs');
if (invokedDirectly) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      const verdict = error instanceof UsageError ? `${BLOCKED} (usage)` : BLOCKED;
      process.stdout.write(`${verdict}: ${error.message}\n`);
      process.exit(error instanceof UsageError ? 2 : 2);
    });
}

export { PASS, FAIL, BLOCKED, UsageError, BlockedError };
