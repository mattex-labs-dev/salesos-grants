#!/usr/bin/env node
/**
 * Blocker status — evaluate every open entry in `BLOCKERS.md` against evidence that
 * can actually be inspected, and say which are still open and what would close them.
 *
 * Why this exists. Three of the four open blockers have now been described in prose
 * for weeks, and the prose has been wrong at least once: `BL-003` said branch
 * protection was "not part of this plan" when the API was in fact returning
 * "Resource not accessible by integration" — a credential problem a human
 * administrator can fix today, not a purchase. A blocker row that nobody re-checks
 * is a rumour with a table cell.
 *
 * So each blocker gets an evidence probe and one of three states:
 *
 *   SOLVED      the evidence exists and this script read it
 *   OPEN        the evidence does not exist; `next` is the exact action
 *   UNKNOWN     this environment cannot see the evidence (no permission, no network)
 *
 * UNKNOWN is never SOLVED. The exit code is 0 only when every blocker is SOLVED.
 *
 * Two blockers are solved by a human running a command (`next` below); two are
 * solved by the host producing an artifact under `docs/evidence/`. The evidence
 * contract is deliberately a file path: "attach the transcript" in a runbook gets
 * skipped, while a path that a program checks does not.
 *
 * Usage:
 *   node scripts/ops/blocker-status.mjs [--offline] [--json] [--only ID]
 *
 * Exit codes: 0 = every open blocker solved; 1 = at least one OPEN; 2 = usage error.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probeApi, ghRunner, OK, PERMISSION, PLAN, ABSENT } from './github-probe.mjs';
import { expectedCheckNames } from './merge-gate.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const EVIDENCE_DIR = path.join(ROOT, 'docs/evidence');

export const SOLVED = 'SOLVED';
export const OPEN = 'OPEN';
export const UNKNOWN = 'UNKNOWN';

/** The six contexts, read from the workflow so a matrix change cannot stale this. */
export function requiredContexts() {
  return expectedCheckNames(fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8'));
}

function readEvidence(name) {
  try {
    return fs.readFileSync(path.join(EVIDENCE_DIR, name), 'utf8');
  } catch {
    return null;
  }
}

function readEvidenceList() {
  try {
    return fs.readdirSync(EVIDENCE_DIR);
  } catch {
    return [];
  }
}

/** `escrow-<custodian>.txt`; the captured group is the custodian the filename claims. */
export const ESCROW_FILE = /^escrow-(.+)\.txt$/;
export const ESCROW_MARKER = /^ESCROW_VERIFY_PASS custodian=(\S+)/m;

/**
 * Two escrow ceremonies, discovered rather than named.
 *
 * The filenames cannot be a fixed pair (`escrow-custodian-a.txt`,
 * `escrow-custodian-b.txt`) because the writer that produces them —
 * `close-blockers-remote.mjs` — names each file after the custodian the operator passed
 * on the command line. A fixed pair therefore demanded files no command in this
 * repository writes: the ceremony could succeed in every respect and `BL-020` would stay
 * OPEN, which is the failure mode this whole contract exists to remove.
 *
 * Discovery is not laxer, it is stricter: each file must *agree with itself*, so one
 * transcript copied to a second filename still counts once and is reported by name.
 */
export function escrowCeremonies(evidence, listFiles) {
  const accepted = [];
  const rejected = [];
  const files = (listFiles() ?? []).filter((file) => ESCROW_FILE.test(file)).sort();
  for (const file of files) {
    const name = ESCROW_FILE.exec(file)[1];
    const match = evidence(file)?.match?.(ESCROW_MARKER);
    if (!match) {
      rejected.push({ file, reason: 'no ESCROW_VERIFY_PASS line' });
    } else if (match[1] !== name) {
      rejected.push({ file, reason: `verifies custodian "${match[1]}", but the filename says "${name}"` });
    } else {
      accepted.push({ file, name, line: match[0].trim() });
    }
  }
  return { accepted, rejected };
}

/**
 * Evidence contract for the host-dependent blockers. Each entry names a file a host
 * operator produces with a command that already exists in this repository, and the
 * marker that file must contain. Nothing here can be satisfied by writing prose.
 */
export const HOST_EVIDENCE = [
  {
    blocker: 'BL-020',
    file: 'host-restore-drill.txt',
    marker: /^RESTORE_DRILL_PASS/m,
    producedBy: 'node scripts/ops/restore-drill.cjs  (on the host, with the real key)',
  },
  {
    blocker: 'BL-020',
    file: 'host-alert-proof.txt',
    marker: /"event":"backup_failed".*"delivered"|"delivered":true/,
    producedBy:
      'remove the key, run grants-backup.service, then paste the journal line and the sink receipt',
  },
  {
    blocker: 'BL-020',
    file: 'host-staging-smoke.txt',
    marker: /STAGING_SMOKE_PASS/,
    producedBy: 'the HEL1 smoke run against synthetic data',
  },
];

/**
 * Probe everything, then decide. `probes` holds the raw API outcomes and is
 * injected by the tests; nothing in `evaluateBlockers` touches the network.
 */
export function evaluateBlockers({
  probes = {},
  contexts = requiredContexts(),
  evidence = readEvidence,
  listEvidence = readEvidenceList,
  offline = false,
} = {}) {
  const results = [];

  // ---- BL-003: the six contexts must be *required*, not merely green.
  const protection = probes.protection;
  const rulesets = probes.rulesets;
  if (offline) {
    results.push({
      id: 'BL-003',
      title: 'required checks on main',
      state: UNKNOWN,
      evidence: 'offline mode: branch-protection state not read',
      next: 're-run without --offline',
    });
  } else if (protection?.kind === OK) {
    const required = protection.body?.required_status_checks?.contexts ?? [];
    const missing = contexts.filter((name) => !required.includes(name));
    results.push({
      id: 'BL-003',
      title: 'required checks on main',
      state: missing.length ? OPEN : SOLVED,
      evidence: missing.length
        ? `protection is readable but ${missing.length} context(s) are not required: ${missing.join(', ')}`
        : `all ${contexts.length} contexts are required on main: ${required.join(', ')}`,
      next: missing.length ? 'gh api -X PATCH .../branches/main/protection with the missing contexts' : null,
    });
  } else if (protection?.kind === PERMISSION) {
    results.push({
      id: 'BL-003',
      title: 'required checks on main',
      state: OPEN,
      evidence:
        `branch protection is NOT plan-limited: the API answers "Resource not accessible by integration", ` +
        `i.e. this credential lacks Administration. Rulesets are plan-limited (${rulesets?.kind ?? 'unknown'}), ` +
        `the classic protection API is not.`,
      next:
        'a repo admin runs, with an admin-capable token:\n' +
        `  gh api -X PUT repos/{owner}/{repo}/branches/main/protection \\\n` +
        `    -F required_status_checks.strict=true \\\n` +
        `    -F 'required_status_checks.contexts[]=${contexts[0]}' ... (all ${contexts.length})\n` +
        '  then `npm run release:readiness` — R3 flips to VERIFIED with no code change',
    });
  } else if (protection?.kind === PLAN) {
    results.push({
      id: 'BL-003',
      title: 'required checks on main',
      state: OPEN,
      evidence: `the classic protection API answers with a plan limit (${protection.cause})`,
      next: 'upgrade the plan, or make the repository public, then set the six contexts as required',
    });
  } else if (protection?.kind === ABSENT) {
    // No protection configured at all is a clean, actionable state — not a mystery.
    results.push({
      id: 'BL-003',
      title: 'required checks on main',
      state: OPEN,
      evidence: 'main has no branch protection configured; all six contexts are advisory only',
      next: 'a repo admin sets the six contexts as required (see docs/BLOCKER-RESOLUTION.md)',
    });
  } else {
    results.push({
      id: 'BL-003',
      title: 'required checks on main',
      state: UNKNOWN,
      evidence: `branch protection unreadable (${protection?.kind ?? 'not probed'}): ${protection?.cause ?? 'no response'}`,
      next: 're-run with a credential that can read repository administration',
    });
  }

  // ---- BL-014 (narrowed): runner isolation.
  //
  // The API can never answer this, so the order of decision matters: an evidence file
  // produced by `runner-isolation-check.cjs` closes it, and absence of one leaves it
  // OPEN with the exact command. Before this existed, `docs/BLOCKER-RESOLUTION.md`
  // told the operator to record a file that nothing read — work that could not close
  // anything.
  const runners = probes.runners;
  const isolation = evidence('host-runner-isolation.txt');
  // Presence and validity are separate: a marker that exists but carries no facts must
  // report *that*, not "no evidence" — otherwise a corrupt artifact looks like an
  // untouched one and the operator re-does the wrong step.
  const isolationMarker = isolation && isolation.match(/^RUNNER_ISOLATION_PASS\b(.*)$/m);

  if (isolationMarker) {
    let facts = null;
    try {
      facts = JSON.parse(isolationMarker[1].trim());
    } catch {
      facts = null;
    }
    if (facts) {
      results.push({
        id: 'BL-014',
        title: 'runner isolation',
        state: SOLVED,
        evidence: `recorded for user ${facts.user} (groups: ${facts.groups}); forbidden listeners ${JSON.stringify(facts.forbidden ?? [])} absent from ${JSON.stringify(facts.listeningPorts ?? [])}`,
        next: null,
      });
    } else {
      results.push({
        id: 'BL-014',
        title: 'runner isolation',
        state: OPEN,
        evidence: 'docs/evidence/host-runner-isolation.txt has a pass marker but no parseable facts',
        next: 're-run: node scripts/ops/runner-isolation-check.cjs --expect-user <name> --forbid-port <port>',
      });
    }
  } else if (offline) {
    results.push({
      id: 'BL-014',
      title: 'runner isolation',
      state: UNKNOWN,
      evidence: 'offline mode and no evidence file',
      next: 're-run without --offline, or record the host check',
    });
  } else {
    const apiNote =
      runners?.kind === OK
        ? `${(runners.body?.runners ?? []).length} runner(s) listed, but isolation is not an API field`
        : `runners API unreadable (${runners?.kind ?? 'not probed'})`;
    results.push({
      id: 'BL-014',
      title: 'runner isolation',
      state: OPEN,
      evidence: `${apiNote}; no docs/evidence/host-runner-isolation.txt`,
      next:
        'on the host, as the runner user:\n' +
        '  node scripts/ops/runner-isolation-check.cjs --expect-user <runner> --forbid-port 5432 \\\n' +
        '    | tee /opt/salesos-grants/docs/evidence/host-runner-isolation.txt\n' +
        '  (or run `npm run blockers:close -- --install --execute`, which collects it)',
    });
  }

  // ---- BL-019: a built, smoke-tested image with a recorded digest.
  const image = probes.image;
  if (offline) {
    results.push({ id: 'BL-019', title: 'docker daemon unreachable on the runner', state: UNKNOWN, evidence: 'offline mode', next: 're-run without --offline' });
  } else if (image?.kind === OK) {
    const success = (image.body ?? []).find((run) => run.conclusion === 'success');
    results.push({
      id: 'BL-019',
      title: 'docker daemon unreachable on the runner',
      state: success ? SOLVED : OPEN,
      evidence: success
        ? `image.yml run ${success.databaseId} succeeded on ${String(success.headSha).slice(0, 7)}`
        : 'no successful image.yml run; the daemon was unreachable for the runner user (run 40859652175)',
      next: success ? null : 'host: grant the runner user docker access (rootless preferred), then dispatch image.yml',
    });
  } else if (image?.kind === PERMISSION) {
    results.push({
      id: 'BL-019',
      title: 'docker daemon unreachable on the runner',
      state: OPEN,
      evidence:
        'run history is readable but there is no successful build; dispatching a new run also needs Actions:write, which this credential lacks',
      next: 'host: grant the runner user docker access, then dispatch image.yml from the UI (or with an Actions:write token)',
    });
  } else {
    results.push({
      id: 'BL-019',
      title: 'docker daemon unreachable on the runner',
      state: UNKNOWN,
      evidence: `workflow runs unreadable (${image?.kind ?? 'not probed'})`,
      next: 'grant Actions:read or check in the UI',
    });
  }

  // ---- BL-020: host evidence files.
  const missing = HOST_EVIDENCE.filter((item) => {
    const body = evidence(item.file);
    return !body || !item.marker.test(body);
  });
  const escrow = escrowCeremonies(evidence, listEvidence);
  const escrowMissing = Math.max(0, 2 - escrow.accepted.length);
  const hostSolved = missing.length === 0 && escrowMissing === 0;
  const rejectedNote = escrow.rejected.length
    ? `; rejected: ${escrow.rejected.map((r) => `${r.file} (${r.reason})`).join(', ')}`
    : '';
  results.push({
    id: 'BL-020',
    title: 'operated recovery proof (timers, alert delivery, escrow, staging)',
    state: hostSolved ? SOLVED : OPEN,
    evidence: hostSolved
      ? `drill, alert, staging and two escrow ceremonies (${escrow.accepted
          .map((e) => e.name)
          .join(', ')}) recorded under docs/evidence/`
      : `${missing.length + escrowMissing} of ${HOST_EVIDENCE.length + 2} required evidence files missing or lacking their marker` +
        (missing.length ? ` (${missing.map((m) => m.file).join(', ')})` : '') +
        (escrow.accepted.length && !hostSolved ? ` (escrow recorded for ${escrow.accepted.map((e) => e.name).join(', ')})` : '') +
        rejectedNote,
    next: hostSolved
      ? null
      : HOST_EVIDENCE.map((item) => `${item.file} ← ${item.producedBy}`)
          .concat([
            'escrow-<custodian>.txt (two different custodians; the filename must match custodian=<name>) ' +
              '← node scripts/ops/escrow-verify.cjs',
          ])
          .join('\n'),
  });

  return { results, solved: results.every((r) => r.state === SOLVED) };
}

function collectProbes(repo, offline) {
  if (offline) return {};
  const api = (endpoint) => probeApi(endpoint, ghRunner);
  const probes = {
    protection: api(`repos/${repo}/branches/main/protection`),
    rulesets: api(`repos/${repo}/rulesets`),
    runners: api(`repos/${repo}/actions/runners`),
  };
  probes.image = probeApi(null, () => {
    return JSON.parse(
      execFileSync(
        'gh',
        ['run', 'list', '--workflow', 'image.yml', '--limit', '20', '--json', 'databaseId,conclusion,headSha'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      ),
    );
  });
  return probes;
}

function main() {
  const argv = process.argv.slice(2);
  let json = false;
  let offline = false;
  let only = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--offline') offline = true;
    else if (argv[i] === '--only') only = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') {
      process.stdout.write('usage: blocker-status.mjs [--offline] [--json] [--only ID]\n');
      return 0;
    } else {
      process.stderr.write(`BLOCKER_STATUS_USAGE: unknown option ${argv[i]}\n`);
      return 2;
    }
  }

  let repo = null;
  if (!offline) {
    try {
      repo = execFileSync('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      repo = null;
    }
  }

  const probes = repo ? collectProbes(repo, offline) : {};
  const report = evaluateBlockers({ probes, offline: offline || !repo });
  const results = only ? report.results.filter((r) => r.id === only) : report.results;

  if (json) {
    process.stdout.write(`${JSON.stringify({ ...report, results }, null, 2)}\n`);
  } else {
    for (const item of results) {
      process.stdout.write(`${item.state.padEnd(8)} ${item.id} ${item.title}\n`);
      for (const line of String(item.evidence).split('\n')) process.stdout.write(`         ${line}\n`);
      if (item.next) {
        process.stdout.write('         next:\n');
        for (const line of String(item.next).split('\n')) process.stdout.write(`           ${line}\n`);
      }
      process.stdout.write('\n');
    }
    const solved = results.filter((r) => r.state === SOLVED).length;
    process.stdout.write(
      `${results.every((r) => r.state === SOLVED) ? 'BLOCKERS_SOLVED' : 'BLOCKERS_REMAIN'} — ${solved}/${results.length} solved\n`,
    );
  }

  return results.every((r) => r.state === SOLVED) ? 0 : 1;
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('blocker-status.mjs');
if (invokedDirectly) process.exitCode = main();
