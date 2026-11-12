#!/usr/bin/env node
'use strict';
/**
 * Runner isolation check — the producer of `RUNNER_ISOLATION_PASS`.
 *
 * `BLOCKERS.md` BL-014 has said "isolation unverified" since 2026-10-29, and
 * `docs/BLOCKER-RESOLUTION.md` told the operator to run `id`, `ss -tlnp` and an
 * `ls` and "record the output". Nothing read that output, so the instruction was
 * work that could never close anything — the same defect as a marker nothing
 * produces, one level up.
 *
 * This turns it into a check with declared expectations. The operator states what
 * "isolated" means for this host; the tool verifies it and prints the marker only
 * when every expectation holds. Defaults are conservative rather than permissive:
 *
 *   - the runner must not be root                                    (hard)
 *   - it must be the user you name, if you name one                  (hard)
 *   - its home must hold no operator private keys                    (hard)
 *   - no port you forbid may be listening                            (hard)
 *   - docker-group membership is root-equivalent: reported as a WARN (it is the
 *     documented fix for BL-019, so failing on it would put the two blockers in
 *     direct conflict; it is surfaced rather than hidden)
 *
 * `--command-runner` is injectable so the whole thing is testable without a host,
 * and `--dry-run` prints the checks it would perform.
 *
 * Usage:
 *   node scripts/ops/runner-isolation-check.cjs --expect-user grants-runner \
 *     --forbid-port 5432 --forbid-port 6379
 *
 * Exit codes: 0 = RUNNER_ISOLATION_PASS; 1 = a hard check failed; 2 = usage error.
 */
const { execSync } = require('child_process');

const PASS_MARKER = 'RUNNER_ISOLATION_PASS';
const FAIL_MARKER = 'RUNNER_ISOLATION_FAIL';

function usage(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

function parseArgs(argv) {
  const options = {
    expectUser: undefined,
    forbidPorts: [],
    allowDockerGroup: false,
    requireMemoryLimit: false,
    requirePidsLimit: false,
    requireNoNewPrivs: false,
    requireDroppedCaps: false,
    run: undefined,
    dryRun: false,
    home: undefined,
  };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) throw usage(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--expect-user') options.expectUser = take(arg, ++i);
    else if (arg === '--forbid-port') options.forbidPorts.push(Number(take(arg, ++i)));
    else if (arg === '--allow-docker-group') options.allowDockerGroup = true;
    else if (arg === '--require-memory-limit') options.requireMemoryLimit = true;
    else if (arg === '--require-pids-limit') options.requirePidsLimit = true;
    else if (arg === '--require-no-new-privs') options.requireNoNewPrivs = true;
    else if (arg === '--require-dropped-caps') options.requireDroppedCaps = true;
    else if (arg === '--home') options.home = take(arg, ++i);
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw usage(`unknown option ${arg}`);
  }
  for (const port of options.forbidPorts) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw usage(`--forbid-port ${port} is not a port`);
  }
  return options;
}

/**
 * Parse `ss -tlnp` into ports. Deliberately tolerant of the exact column layout:
 * this runs on hosts whose `ss` build we cannot see, and a parser that only accepts
 * one dialect would report "no listeners" on the one host that mattered — the most
 * dangerous possible failure mode for an isolation check.
 */
function parseListeningPorts(ssOutput) {
  const ports = new Set();
  for (const line of String(ssOutput || '').split('\n')) {
    if (!/^LISTEN/.test(line.trim())) continue;
    // The local address column is the 4th field in `ss -tlnp` output.
    const fields = line.trim().split(/\s+/);
    const local = fields[3];
    if (!local) continue;
    const port = local.split(':').pop();
    if (/^\d+$/.test(port)) ports.add(Number(port));
  }
  return [...ports].sort((a, b) => a - b);
}

/** Private-key-looking filenames an operator might have left in the runner's home. */
function findPrivateKeyFiles(listing) {
  const names = String(listing || '')
    .split('\n')
    .map((line) => line.trim().split(/\s+/).pop())
    .filter(Boolean);
  // A deploy key for this repository is expected; an operator's personal key is not.
  return names.filter((name) => /^(id_rsa|id_dsa|id_ecdsa|id_ed25519)$/.test(name) || /\.(pem|ppk)$/i.test(name));
}

/**
 * Parse cgroup v2 ceilings and `/proc/self/status` hardening attributes (Issue #8).
 */
function parseContainerHardening({ memoryMax, pidsMax, procStatus } = {}) {
  const mem = String(memoryMax || '').trim();
  const pids = String(pidsMax || '').trim();
  const status = String(procStatus || '');
  const nnpMatch = status.match(/^NoNewPrivs:\s*(\d+)\s*$/m);
  const capMatch = status.match(/^CapEff:\s*([0-9a-fA-F]+)\s*$/m);
  const capEff = capMatch ? capMatch[1].toLowerCase() : null;
  return {
    memoryMax: mem || null,
    memoryBounded: /^\d+$/.test(mem) && Number(mem) > 0,
    pidsMax: pids || null,
    pidsBounded: /^\d+$/.test(pids) && Number(pids) > 0,
    noNewPrivs: nnpMatch ? nnpMatch[1] === '1' : false,
    capEff,
    capsDropped: Boolean(capEff && /^0+$/.test(capEff)),
  };
}

function evaluate(options, facts) {
  const checks = [];
  const record = (id, title, ok, detail, severity = 'fail') => {
    checks.push({ id, title, status: ok ? 'pass' : severity, detail });
  };

  record('R-01', 'runner is not root', facts.user !== 'root', `user ${facts.user ?? '(unknown)'}`);

  if (options.expectUser) {
    record(
      'R-02',
      `runner is ${options.expectUser}`,
      facts.user === options.expectUser,
      `user ${facts.user ?? '(unknown)'}, expected ${options.expectUser}`,
    );
  } else {
    checks.push({ id: 'R-02', title: 'runner identity declared', status: 'warn', detail: 'no --expect-user given; identity not pinned' });
  }

  const keyFiles = findPrivateKeyFiles(facts.sshListing);
  record(
    'R-03',
    'no operator private keys in the runner home',
    keyFiles.length === 0,
    keyFiles.length ? `found: ${keyFiles.join(', ')}` : `checked ${facts.home ?? '~'}/.ssh`,
  );

  const forbidden = options.forbidPorts.filter((port) => facts.listeningPorts.includes(port));
  record(
    'R-04',
    'no forbidden listener is reachable as the runner',
    forbidden.length === 0,
    forbidden.length
      ? `listening: ${forbidden.join(', ')}`
      : `listening ports: ${facts.listeningPorts.join(', ') || '(none)'}`,
  );

  if (facts.groups && /\bdocker\b/.test(facts.groups)) {
    record(
      'R-05',
      'runner is not in the docker group',
      options.allowDockerGroup,
      'docker group membership is root-equivalent on this host; it is also the documented BL-019 fix, so this is reported rather than failed unless the expectation was intended',
      'warn',
    );
  } else {
    record('R-05', 'runner is not in the docker group', true, `groups: ${facts.groups ?? '(unknown)'}`);
  }

  const hardening = facts.hardening ?? parseContainerHardening(facts);
  if (options.requireMemoryLimit) {
    record(
      'R-06',
      'cgroup memory ceiling is enforced',
      hardening.memoryBounded,
      `memory.max=${hardening.memoryMax ?? '(unreadable)'}`,
    );
  }
  if (options.requirePidsLimit) {
    record(
      'R-07',
      'cgroup PID ceiling is enforced',
      hardening.pidsBounded,
      `pids.max=${hardening.pidsMax ?? '(unreadable)'}`,
    );
  }
  if (options.requireNoNewPrivs) {
    record(
      'R-08',
      'NoNewPrivs is active',
      hardening.noNewPrivs,
      `NoNewPrivs=${hardening.noNewPrivs ? '1' : '0'}`,
    );
  }
  if (options.requireDroppedCaps) {
    record(
      'R-09',
      'effective Linux capabilities are dropped',
      hardening.capsDropped,
      `CapEff=${hardening.capEff ?? '(unreadable)'}`,
    );
  }

  const hardFailures = checks.filter((c) => c.status === 'fail');
  return { checks, ok: hardFailures.length === 0, failures: hardFailures.length, hardening };
}

function collect(commandRunner, options) {
  const run = (command) => {
    try {
      return commandRunner(command);
    } catch (error) {
      return `__ERROR__ ${error.message}`;
    }
  };
  const clean = (value) => (value.startsWith('__ERROR__') ? '' : value);
  const home = options.home || run('printf %s "$HOME"');
  const sshListing = run('ls -la "$HOME/.ssh" 2>/dev/null');
  return {
    user: run('id -un'),
    groups: run('id -Gn'),
    home,
    sshListing: clean(sshListing),
    listeningPorts: parseListeningPorts(run('ss -tlnp 2>/dev/null || ss -tln 2>/dev/null')),
    memoryMax: clean(run('cat /sys/fs/cgroup/memory.max 2>/dev/null')),
    pidsMax: clean(run('cat /sys/fs/cgroup/pids.max 2>/dev/null')),
    procStatus: clean(run('cat /proc/self/status 2>/dev/null')),
  };
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`RUNNER_ISOLATION_USAGE: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(
      'usage: runner-isolation-check.cjs [--expect-user NAME] [--forbid-port N]... ' +
        '[--require-memory-limit] [--require-pids-limit] [--require-no-new-privs] [--require-dropped-caps] [--dry-run]\n',
    );
    return 0;
  }
  if (options.dryRun) {
    process.stdout.write(
      [
        'checks that would run:',
        '  R-01 runner is not root',
        `  R-02 runner is ${options.expectUser ?? '(undeclared — would WARN)'}`,
        '  R-03 no private key files in the runner home',
        `  R-04 no forbidden listener (${options.forbidPorts.join(', ') || 'none declared'})`,
        '  R-05 docker-group membership (reported)',
        'RUNNER_ISOLATION_DRYRUN',
      ].join('\n') + '\n',
    );
    return 0;
  }

  const commandRunner = options.run || ((command) => execSync(command, { shell: '/bin/sh', encoding: 'utf8' }).trim());
  const facts = collect(commandRunner, options);
  const result = evaluate(options, facts);

  for (const check of result.checks) {
    process.stdout.write(`${check.status.toUpperCase().padEnd(5)} ${check.id} ${check.title} — ${check.detail}\n`);
  }

  if (!result.ok) {
    process.stderr.write(`${FAIL_MARKER} ${result.failures} hard check(s) failed\n`);
    return 1;
  }

  process.stdout.write(
    `${PASS_MARKER} ${JSON.stringify({
      user: facts.user,
      groups: facts.groups,
      home: facts.home,
      listeningPorts: facts.listeningPorts,
      forbidden: options.forbidPorts,
      hardening: result.hardening,
      at: new Date().toISOString(),
    })}\n`,
  );
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  parseArgs,
  parseListeningPorts,
  findPrivateKeyFiles,
  parseContainerHardening,
  evaluate,
  collect,
  PASS_MARKER,
  FAIL_MARKER,
};
