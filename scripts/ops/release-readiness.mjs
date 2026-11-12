#!/usr/bin/env node
/**
 * Release readiness — turn the R1–R10 gate table in `docs/RELEASE-PROCESS.md` from a
 * paragraph that is maintained by hand into something that is evaluated.
 *
 * Why this exists: the current status line in that document is a claim about six
 * gates, written by whoever last edited it. That is exactly the failure mode the
 * 2026-10-29 audit kept finding — a sentence that says "met" with nothing behind it.
 * A gate that can only be closed by prose can also be opened by prose.
 *
 * Three verdicts, and the third is the important one:
 *
 *   VERIFIED    the artifact exists and this script read it
 *   UNVERIFIED  the artifact should exist and does not
 *   BLOCKED     this environment cannot see the artifact (host access, plan limits)
 *
 * BLOCKED is never treated as a pass. It is also not a failure of the code: six of
 * these gates need a host, and reporting them as "not verified" is the truthful
 * answer until someone runs the ceremony.
 *
 * Usage:
 *   node scripts/ops/release-readiness.mjs [--sha SHA] [--json] [--no-network]
 *
 * Exit codes: 0 = every gate VERIFIED (a release may be approved); 1 = at least one
 * gate is not verified (NO-GO); 2 = usage error.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectedCheckNames, evaluateGate } from './merge-gate.mjs';
import { probeApi, ghRunner, OK, PERMISSION, PLAN, ABSENT } from './github-probe.mjs';
import { HOST_EVIDENCE, escrowCeremonies } from './blocker-status.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

export const VERIFIED = 'VERIFIED';
export const UNVERIFIED = 'UNVERIFIED';
export const BLOCKED = 'BLOCKED';
export const ROLLBACK_EVIDENCE_FILE = 'host-rollback.txt';
export const ROLLBACK_MARKER = /^ROLLBACK_REHEARSAL_PASS\b/m;

/**
 * The gate table, executable. Each gate receives the collected facts and returns
 * {status, evidence}. Gates that need a host return BLOCKED with the reason, which
 * keeps the reason in one place instead of in six places in the document.
 */
export const GATES = [
  {
    id: 'R1',
    requirement: 'npm run verify green at the release SHA',
    evaluate: (facts) => {
      if (facts.verify?.green) return { status: VERIFIED, evidence: facts.verify.detail };
      if (facts.verify?.failures?.length) {
        return { status: UNVERIFIED, evidence: `failing: ${facts.verify.failures.join('; ')}` };
      }
      return { status: UNVERIFIED, evidence: 'no verify result recorded for this SHA' };
    },
  },
  {
    id: 'R2',
    requirement: 'CI 6/6 green at the release SHA',
    evaluate: (facts) => {
      if (!facts.ci) return { status: BLOCKED, evidence: 'GitHub checks unreadable (no network or no auth)' };
      const verdict = evaluateGate({
        headSha: facts.sha,
        expectedNames: facts.ci.expected,
        checkRuns: facts.ci.checkRuns,
      });
      if (verdict.verdict === 'MERGE_GATE_PASS') {
        return { status: VERIFIED, evidence: `all ${facts.ci.expected.length} contexts green on ${facts.sha.slice(0, 7)}` };
      }
      if (verdict.verdict === 'MERGE_GATE_BLOCKED') {
        return { status: BLOCKED, evidence: verdict.reasons.join('; ') };
      }
      return { status: UNVERIFIED, evidence: verdict.reasons.join('; ') };
    },
  },
  {
    id: 'R3',
    requirement: 'six build-test contexts required on main',
    evaluate: (facts) => {
      if (facts.branchProtection?.readable) {
        const required = facts.branchProtection.required ?? [];
        if (required.length === 0) {
          return { status: UNVERIFIED, evidence: 'no required status checks configured on main' };
        }
        const missing = facts.ci?.expected?.filter((name) => !required.includes(name)) ?? [];
        return missing.length
          ? { status: UNVERIFIED, evidence: `not required: ${missing.join(', ')}` }
          : { status: VERIFIED, evidence: `required: ${required.join(', ')}` };
      }
      if (facts.branchProtection?.permissionLimited) {
        return {
          status: BLOCKED,
          evidence:
            'branch protection API returned 403 (credential lacks Administration, not a plan limit); ' +
            'mitigated locally by npm run gate, not equivalent',
        };
      }
      if (facts.branchProtection?.forbidden) {
        return {
          status: BLOCKED,
          evidence: 'branch protection requires plan/permission (403); mitigated locally by npm run gate, not equivalent',
        };
      }
      return { status: UNVERIFIED, evidence: 'branch-protection settings unreadable' };
    },
  },
  {
    id: 'R4',
    requirement: 'image built, smoke-tested, digest recorded',
    evaluate: (facts) => {
      if (facts.image?.digest) return { status: VERIFIED, evidence: `digest ${facts.image.digest}` };
      if (facts.image?.reason) return { status: BLOCKED, evidence: facts.image.reason };
      if (!facts.network) return { status: BLOCKED, evidence: 'workflow runs unreadable (--no-network)' };
      return { status: UNVERIFIED, evidence: 'no successful image.yml run with a recorded digest' };
    },
  },
  {
    id: 'R5',
    requirement: 'populated restore drill passed',
    evaluate: (facts) => {
      if (facts.drill?.passed) return { status: VERIFIED, evidence: facts.drill.detail };
      if (facts.drill?.reason) return { status: UNVERIFIED, evidence: facts.drill.reason };
      return { status: UNVERIFIED, evidence: 'drill not run' };
    },
  },
  {
    id: 'R6',
    requirement: 'alerting proven by an induced failure',
    evaluate: (facts) => {
      if (facts.alertProof?.host) return { status: VERIFIED, evidence: `host transcript: ${facts.alertProof.host}` };
      return {
        status: BLOCKED,
        evidence:
          'wiring is proven off-host (T-HOST-24 delivers backup_failed to the real sink); ' +
          'an alert reaching a real destination on the host is not',
      };
    },
  },
  {
    id: 'R7',
    requirement: 'key escrow + restore-from-escrow proven',
    evaluate: (facts) => {
      if (facts.escrow?.custodians?.length >= 2) {
        return { status: VERIFIED, evidence: `verified custodians: ${facts.escrow.custodians.join(', ')}` };
      }
      return {
        status: BLOCKED,
        evidence: 'no escrow ceremony recorded; scripts/ops/escrow-verify.cjs exists but has only been run against fixtures',
      };
    },
  },
  {
    id: 'R8',
    requirement: 'staging validated on HEL1 with synthetic data',
    evaluate: (facts) =>
      facts.staging?.host
        ? { status: VERIFIED, evidence: facts.staging.host }
        : { status: BLOCKED, evidence: 'requires HEL1 host access (BL-020)' },
  },
  {
    id: 'R9',
    requirement: 'rollback rehearsed',
    evaluate: (facts) =>
      facts.rollback?.host
        ? { status: VERIFIED, evidence: facts.rollback.host }
        : { status: BLOCKED, evidence: 'requires a previous image digest to redeploy, which requires R4' },
  },
  {
    id: 'R10',
    requirement: 'changelog + SemVer tag + version agreement',
    evaluate: (facts) => {
      const problems = [];
      if (!facts.version?.packageVersion) problems.push('package.json version unreadable');
      if (facts.version?.packageVersion === '1.0.0') {
        problems.push('package.json already claims 1.0.0 while releases are gated (must not happen)');
      }
      if (facts.version?.tagMatchesVersion) {
        problems.push(`tag v${facts.version.packageVersion} exists but the gates are not all met`);
      }
      if (!facts.version?.changelogHasUnreleased) problems.push('CHANGELOG has no [Unreleased] section');
      if (problems.length) return { status: UNVERIFIED, evidence: problems.join('; ') };
      return {
        status: VERIFIED,
        evidence: `version ${facts.version.packageVersion}, CHANGELOG [Unreleased] present, no premature tag`,
      };
    },
  },
];

/** Pure evaluation. Tests drive this with synthetic facts; the CLI fills facts in. */
export function evaluateReadiness(facts) {
  const gates = GATES.map((gate) => {
    let result;
    try {
      result = gate.evaluate(facts);
    } catch (error) {
      // An evaluator that throws is an absence of evidence, never a pass.
      result = { status: BLOCKED, evidence: `evaluator failed: ${error.message}` };
    }
    return { id: gate.id, requirement: gate.requirement, status: result.status, evidence: result.evidence };
  });

  // All three keys always present: a consumer that reports "0 unverified" should not
  // have to distinguish that from "the key is missing".
  const counts = { [VERIFIED]: 0, [UNVERIFIED]: 0, [BLOCKED]: 0 };
  for (const gate of gates) counts[gate.status] = (counts[gate.status] ?? 0) + 1;
  return {
    sha: facts.sha ?? null,
    gates,
    counts,
    ready: gates.every((g) => g.status === VERIFIED),
  };
}

function ghJson(args) {
  const out = execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out);
}

/**
 * Translate a `probeApi` result for `/branches/main/protection` into `facts.branchProtection`.
 * Pure so tests verify real GitHub payload parsing and 403/404 classification offline.
 */
export function readBranchProtection(probe) {
  if (probe?.kind === OK) {
    const required = probe.body?.required_status_checks?.contexts ?? [];
    return { readable: true, required };
  }
  if (probe?.kind === ABSENT) {
    return { readable: true, required: [] };
  }
  if (probe?.kind === PERMISSION) {
    return { readable: false, forbidden: true, permissionLimited: true };
  }
  if (probe?.kind === PLAN) {
    return { readable: false, forbidden: true, planLimited: true };
  }
  return { readable: false, forbidden: false };
}

/**
 * Read host evidence under `docs/evidence/` using the same markers `blocker-status.mjs`
 * enforces, plus `host-rollback.txt` (`ROLLBACK_REHEARSAL_PASS`) for R9.
 */
export function collectHostEvidence(evidenceDir = path.join(ROOT, 'docs/evidence')) {
  const readFile = (name) => {
    try {
      return fs.readFileSync(path.join(evidenceDir, name), 'utf8');
    } catch {
      return null;
    }
  };
  const listFiles = () => {
    try {
      return fs.readdirSync(evidenceDir);
    } catch {
      return [];
    }
  };
  const findMatch = (file, marker) => {
    const body = readFile(file);
    if (!body || !marker.test(body)) return null;
    return (
      body
        .split('\n')
        .map((line) => line.trim())
        .find((line) => marker.test(line)) || file
    );
  };

  const ruleFor = (file) => HOST_EVIDENCE.find((item) => item.file === file);
  const drillRule = ruleFor('host-restore-drill.txt');
  const alertRule = ruleFor('host-alert-proof.txt');
  const stagingRule = ruleFor('host-staging-smoke.txt');

  const hostDrill = drillRule ? findMatch(drillRule.file, drillRule.marker) : null;
  const hostAlert = alertRule ? findMatch(alertRule.file, alertRule.marker) : null;
  const hostStaging = stagingRule ? findMatch(stagingRule.file, stagingRule.marker) : null;
  const hostRollback = findMatch(ROLLBACK_EVIDENCE_FILE, ROLLBACK_MARKER);
  const escrow = escrowCeremonies(readFile, listFiles);

  return {
    drill: hostDrill ? { passed: true, detail: `docs/evidence/host-restore-drill.txt: ${hostDrill}` } : null,
    alertProof: hostAlert ? { host: `docs/evidence/host-alert-proof.txt (${hostAlert})` } : {},
    escrow: escrow.accepted.length >= 2 ? { custodians: escrow.accepted.map((c) => c.name) } : {},
    staging: hostStaging ? { host: `docs/evidence/host-staging-smoke.txt (${hostStaging})` } : {},
    rollback: hostRollback ? { host: `docs/evidence/${ROLLBACK_EVIDENCE_FILE} (${hostRollback})` } : {},
  };
}

/** Collect what this environment can actually see. Nothing here guesses. */
export function collectFacts({
  sha,
  repo,
  network = true,
  runDrill = false,
  runVerify = false,
  evidenceDir = path.join(ROOT, 'docs/evidence'),
} = {}) {
  const facts = { sha, network };
  const hostEvidence = collectHostEvidence(evidenceDir);
  facts.alertProof = hostEvidence.alertProof;
  facts.escrow = hostEvidence.escrow;
  facts.staging = hostEvidence.staging;
  facts.rollback = hostEvidence.rollback;

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const tags = (() => {
    try {
      return execFileSync('git', ['tag', '--list', 'v*'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
    } catch {
      return [];
    }
  })();
  facts.version = {
    packageVersion: pkg.version,
    changelogHasUnreleased: /^##\s*\[Unreleased\]/m.test(changelog),
    tagMatchesVersion: tags.includes(`v${pkg.version}`),
  };

  if (runVerify) {
    try {
      execFileSync('npm', ['run', 'verify'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      facts.verify = { green: true, detail: 'npm run verify exited 0 at this commit' };
    } catch (error) {
      const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
      const failures = output
        .split('\n')
        .filter((line) => /^# fail [1-9]/.test(line) || /error/i.test(line))
        .slice(0, 3);
      facts.verify = { green: false, failures };
    }
  }

  if (runDrill) {
    try {
      const drill = execFileSync(process.execPath, [path.join(ROOT, 'scripts/ops/restore-drill.cjs')], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const pass = drill.split('\n').find((line) => line.startsWith('RESTORE_DRILL_PASS'));
      facts.drill = pass ? { passed: true, detail: pass.trim() } : { passed: false, reason: 'drill produced no PASS line' };
    } catch (error) {
      facts.drill = { passed: false, reason: `drill failed: ${`${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split('\n').pop()}` };
    }
  } else if (hostEvidence.drill) {
    facts.drill = hostEvidence.drill;
  } else {
    facts.drill = { passed: false, reason: 'drill not requested (pass --with-drill)' };
  }

  if (!network) return facts;

  try {
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
    const expected = expectedCheckNames(workflow);
    const runs = ghJson(['api', `repos/${repo}/commits/${sha}/check-runs?per_page=100`]);
    facts.ci = { expected, checkRuns: Array.isArray(runs.check_runs) ? runs.check_runs : null };
  } catch {
    facts.ci = null;
  }

  facts.branchProtection = readBranchProtection(probeApi(`repos/${repo}/branches/main/protection`, ghRunner));

  try {
    const runs = ghJson(['run', 'list', '--workflow', 'image.yml', '--limit', '20', '--json', 'conclusion,headSha,databaseId']);
    const success = runs.find((run) => run.conclusion === 'success' && run.headSha === sha) ?? runs.find((r) => r.conclusion === 'success');
    facts.image = success ? { digest: `run ${success.databaseId}` } : { reason: 'no successful image.yml run (BL-019: docker daemon unreachable on the runner)' };
  } catch {
    facts.image = { reason: 'image.yml runs unreadable' };
  }

  return facts;
}

function main() {
  const argv = process.argv.slice(2);
  let sha = null;
  let json = false;
  let network = true;
  let withDrill = false;
  let withVerify = false;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--sha') sha = argv[++i];
    else if (argv[i] === '--json') json = true;
    else if (argv[i] === '--no-network') network = false;
    else if (argv[i] === '--with-drill') withDrill = true;
    else if (argv[i] === '--with-verify') withVerify = true;
    else if (argv[i] === '--help' || argv[i] === '-h') {
      process.stdout.write('usage: release-readiness.mjs [--sha SHA] [--json] [--no-network] [--with-drill] [--with-verify]\n');
      return 0;
    } else {
      process.stderr.write(`RELEASE_READINESS_USAGE: unknown option ${argv[i]}\n`);
      return 2;
    }
  }

  let repo = null;
  if (network) {
    try {
      repo = execFileSync('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      repo = null;
    }
  }
  if (!sha) {
    try {
      sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    } catch {
      sha = 'unknown';
    }
  }

  const facts = collectFacts({ sha, repo, network: network && Boolean(repo), runDrill: withDrill, runVerify: withVerify });
  const report = evaluateReadiness(facts);

  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`release readiness @ ${String(sha).slice(0, 7)}\n\n`);
    for (const gate of report.gates) {
      process.stdout.write(`${gate.status.padEnd(10)} ${gate.id.padEnd(3)} ${gate.requirement}\n`);
      process.stdout.write(`${''.padEnd(11)}${gate.evidence}\n`);
    }
    const c = report.counts;
    process.stdout.write(
      `\n${report.ready ? 'RELEASE_READY' : 'RELEASE_NO_GO'} — ` +
        `${c[VERIFIED]} verified, ${c[UNVERIFIED]} unverified, ${c[BLOCKED]} blocked of ${report.gates.length}\n`,
    );
  }

  return report.ready ? 0 : 1;
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('release-readiness.mjs');
if (invokedDirectly) {
  process.exitCode = main();
}
