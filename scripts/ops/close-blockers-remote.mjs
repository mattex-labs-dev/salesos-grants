#!/usr/bin/env node
/**
 * Close the host-side blockers from one command, over SSH.
 *
 * The four blockers are not code problems any more; they are ceremonies. Three of
 * them (BL-014, BL-019, BL-020) need a machine this repository cannot reach from a
 * sandbox, and doing them by hand is how the last four weeks went. This script runs
 * the whole ceremony in a fixed order, refuses to continue when a step fails, and —
 * the part that matters — writes the evidence files **only from output it actually
 * captured**, so `npm run blockers` cannot be satisfied by this script guessing.
 *
 * Nothing here is destructive except the deploy installer, which is opt-in:
 *
 *   1. preflight            read-only
 *   2. install              --install (opt-in; dry run at the installer level first)
 *   3. backup run           starts grants-backup.service (writes a new archive)
 *   4. archive verification authenticates the newest REAL archive, not a fixture
 *   5. restore drill        the full restore path, on this host
 *   6. induced failure      a backup with a deliberately absent key → alert delivery
 *   7. staging smoke        HTTP surface, against --staging-url
 *   8. escrow               consumed from custodian transcripts; never automated
 *
 * Usage:
 *   node scripts/ops/close-blockers-remote.mjs --host deploy@hel1-01 \
 *     --staging-url http://127.0.0.1:8080 --api-key-env SALESOS_GRANTS_API_KEY \
 *     --custodian alice=/secure/escrow/alice.txt \
 *     --custodian bob=/secure/escrow/bob.txt
 *
 *   add --execute to actually run it; without it, every command is printed only.
 *
 * Exit codes: 0 = all evidence collected; 1 = a step failed or a marker was missing;
 * 2 = usage error.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const EVIDENCE_DIR = path.join(ROOT, 'docs/evidence');

export const MARKERS = {
  drill: /^RESTORE_DRILL_PASS/m,
  verify: /^VERIFY_REMOTE_PASS/m,
  alert: /^ALERT(?:_DELIVERED)? \{"event":"backup_failed"[^\n]*"delivered":true/m,
  staging: /^STAGING_SMOKE_PASS/m,
  escrow: /^ESCROW_VERIFY_PASS custodian=(\S+)/m,
  runnerIsolation: /^RUNNER_ISOLATION_PASS/m,
};

export function parseArgs(argv) {
  const options = {
    host: undefined,
    appDir: '/opt/salesos-grants',
    envFile: '/etc/salesos-grants/backup.env',
    stagingUrl: undefined,
    apiKeyEnv: undefined,
    custodians: [],
    runnerUser: undefined,
    forbidPorts: [],
    sinkJsonl: undefined,
    install: false,
    execute: false,
    json: false,
  };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) {
      const error = new Error(`${flag} requires a value`);
      error.isUsage = true;
      throw error;
    }
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host') options.host = take(arg, ++i);
    else if (arg === '--app-dir') options.appDir = take(arg, ++i);
    else if (arg === '--env-file') options.envFile = take(arg, ++i);
    else if (arg === '--staging-url') options.stagingUrl = take(arg, ++i);
    else if (arg === '--api-key-env') options.apiKeyEnv = take(arg, ++i);
    else if (arg === '--sink-jsonl') options.sinkJsonl = take(arg, ++i);
    else if (arg === '--custodian') options.custodians.push(take(arg, ++i));
    else if (arg === '--runner-user') {
      const user = take(arg, ++i);
      if (!/^[a-z_][a-z0-9._-]*$/i.test(user)) {
        const error = new Error(`--runner-user "${user}" must be a simple account identifier`);
        error.isUsage = true;
        throw error;
      }
      options.runnerUser = user;
    }
    else if (arg === '--forbid-port') {
        const port = Number(take(arg, ++i));
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          const error = new Error(`--forbid-port must be 1-65535, got ${port}`);
          error.isUsage = true;
          throw error;
        }
        options.forbidPorts.push(port);
      }
    else if (arg === '--install') options.install = true;
    else if (arg === '--execute') options.execute = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else {
      const error = new Error(`unknown option ${arg}`);
      error.isUsage = true;
      throw error;
    }
  }
  return options;
}

/** Custodian specs are `name=path`. Duplicate names are refused: two files, two people. */
export function parseCustodians(specs) {
  const out = [];
  for (const spec of specs) {
    const eq = spec.indexOf('=');
    if (eq <= 0) {
      const error = new Error(`--custodian expects name=path, got "${spec}"`);
      error.isUsage = true;
      throw error;
    }
    const name = spec.slice(0, eq).trim();
    const file = spec.slice(eq + 1).trim();
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) {
      const error = new Error(`custodian name "${name}" must be a simple identifier`);
      error.isUsage = true;
      throw error;
    }
    out.push({ name, file });
  }
  const names = out.map((c) => c.name);
  if (new Set(names).size !== names.length) {
    const error = new Error(`custodian names must be distinct (got ${names.join(', ')})`);
    error.isUsage = true;
    throw error;
  }
  return out;
}

/**
 * Remote command strings. Each one sources the environment file the units use, so
 * the ceremony runs with exactly the configuration systemd would give it — not with
 * whatever the operator's interactive shell happens to export.
 */
export function remoteSteps(options) {
  if (
    options.runnerUser &&
    options.runnerUser !== '<runner-user>' &&
    !/^[a-z_][a-z0-9._-]*$/i.test(options.runnerUser)
  ) {
    throw new Error(`unsafe --runner-user '${options.runnerUser}': expected a POSIX account name`);
  }
  // Defaults, because a caller building options by hand (a test, a wrapper script)
  // should not have to know that an empty port list is expected to be an array.
  const forbidPorts = options.forbidPorts ?? [];
  const env = `set -a; . ${options.envFile}; set +a;`;
  const cd = `cd ${options.appDir};`;
  return [
    {
      id: 'preflight',
      title: 'host preflight (read-only)',
      command: `${cd} node -- scripts/ops/host-preflight.cjs --app-dir ${options.appDir} --env-file ${options.envFile}`,
      expect: /HOST_PREFLIGHT/,
    },
    {
      id: 'install',
      title: 'install units (dry run first, then --apply)',
      optional: !options.install,
      command: `${cd} deploy/install-host.sh --apply`,
      expect: /INSTALL_OK|INSTALL_DRYRUN/,
    },
    {
      id: 'backup',
      title: 'one backup run through the real unit',
      command: `sudo systemctl start --wait grants-backup.service && systemctl show -p Result --value grants-backup.service`,
      expect: /success/,
    },
    {
      id: 'archive-verify',
      title: 'authenticate the newest REAL archive (not a fixture)',
      command:
        `${env} ${cd} ` +
        `LATEST=$(ls -1t "$GRANTS_SNAPSHOT_DIR"/*.enc.json | head -1) && ` +
        `printf '%s\\0' "$LATEST" > /tmp/grants-newest.nul && ` +
        `node scripts/ops/verify-remote.cjs --list-nul /tmp/grants-newest.nul --out-dir "$GRANTS_SNAPSHOT_DIR" ` +
        `--key-file "$GRANTS_KEY_FILE" --expect-min-records 1`,
      expect: MARKERS.verify,
    },
    {
      id: 'runner-isolation',
      title: 'runner isolation (identity, keys, listeners)',
      // Without a declared runner identity the check cannot judge anything, and
      // guessing one would defeat the purpose. Skipped, and said so.
      optional: !options.runnerUser,
      // Runs over SSH as the deploy user unless already logged in as the runner;
      // switch to the declared runner account so `id -un` and `$HOME/.ssh` inspect
      // the CI runner identity rather than the SSH operator account.
      command: (() => {
        const checkCmd =
          `node scripts/ops/runner-isolation-check.cjs --expect-user ${options.runnerUser}` +
          (forbidPorts.length ? ` ${forbidPorts.map((p) => `--forbid-port ${p}`).join(' ')}` : '');
        return `${cd} if [ "$(id -un)" = "${options.runnerUser}" ]; then ${checkCmd}; else sudo -n -u ${options.runnerUser} ${checkCmd}; fi`;
      })(),
      expect: MARKERS.runnerIsolation,
    },
    {
      id: 'drill',
      title: 'restore drill on this host',
      command: `${cd} node scripts/ops/restore-drill.cjs`,
      expect: MARKERS.drill,
    },
    {
      id: 'induced-failure',
      title: 'induced failure reaches the alert sink',
      // A deliberately absent key path, NOT the real key. Deleting the real key to
      // prove alerting works would trade a recovery capability for a test result.
      command:
        `${env} ${cd} node scripts/ops/backup-run.cjs ` +
        `--runtime-dir "$GRANTS_RUNTIME_DIR" --key-file /nonexistent/grants-key-for-alert-test ` +
        `--out-dir "$GRANTS_SNAPSHOT_DIR" --label alert-proof --alert-command "$GRANTS_ALERT_COMMAND"`,
      expect: MARKERS.alert,
      expectFailure: true,
    },
  ];
}

function localStep(options) {
  if (!options.stagingUrl) return null;
  const args = ['scripts/ops/staging-smoke.mjs', '--base-url', options.stagingUrl];
  if (options.apiKeyEnv) {
    const key = process.env[options.apiKeyEnv];
    if (key) args.push('--api-key', key);
  }
  return {
    id: 'staging-smoke',
    title: 'staging HTTP smoke (run locally, against the staging URL)',
    command: `${process.execPath} ${args.join(' ')}`,
    expect: MARKERS.staging,
  };
}

/**
 * Every step the ceremony will run, in order, including the one that is not remote.
 *
 * `remoteSteps` is only the SSH part; the staging smoke runs *here*, against
 * `--staging-url`, and its artifact is required for `BL-020` all the same. Anything that
 * documents the ceremony from `remoteSteps` alone therefore understates it by a step
 * whose evidence the acceptance check still demands — which is how a run can look
 * complete and fail on a file the operator was never told about.
 */
export function ceremonyPlan(options) {
  const steps = remoteSteps(options).map((step) => ({
    id: step.id,
    title: step.title,
    optional: Boolean(step.optional),
    where: 'host',
  }));
  const local = localStep(options);
  if (local) steps.push({ id: local.id, title: local.title, optional: false, where: 'local' });
  return steps;
}

/**
 * Run everything. `run` is injected: (command) => { status, stdout, stderr }.
 * The default runs the command over SSH. Tests pass a fake and assert the script
 * never claims success for a step whose marker is absent.
 */
export function runCeremony(options, run, { dryRun = false } = {}) {
  const steps = [];
  const remote = remoteSteps(options);

  if (dryRun) {
    // A dry run prints the plan. It must not evaluate markers against its own echo:
    // that would report every step as failed, or worse, teach the operator to ignore
    // the word "failed" in this output.
    for (const step of remote) {
      steps.push({
        id: step.id,
        title: step.title,
        status: step.optional ? 'skipped' : 'planned',
        detail: step.optional ? step.skippedReason ?? 'not requested (--install)' : step.command,
      });
    }
    const local = localStep(options);
    if (local) steps.push({ id: local.id, title: local.title, status: 'planned', detail: local.command });
    return steps;
  }

  for (const step of remote) {
    if (step.optional) {
      steps.push({
        id: step.id,
        title: step.title,
        status: 'skipped',
        detail: step.skippedReason ?? 'not requested (--install)',
      });
      continue;
    }
    const result = run(step.command);
    const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
    const failed = step.expectFailure ? result.status === 0 : result.status !== 0;
    if (failed) {
      steps.push({
        id: step.id,
        title: step.title,
        status: 'failed',
        detail: `${step.expectFailure ? 'expected a non-zero exit' : 'exit ' + result.status}: ${combined.trim().split('\n').slice(-1)[0] || 'no output'}`,
      });
      // Stop at the first failure: a later step's output would be misleading, and
      // continuing past a failed backup to "verify the archive" would verify the
      // previous night's file while looking like success.
      break;
    }
    if (step.expect && !step.expect.test(combined)) {
      steps.push({ id: step.id, title: step.title, status: 'failed', detail: 'expected marker absent from output' });
      break;
    }
    const trimmed = combined.trim();
    steps.push({
      id: step.id,
      title: step.title,
      status: 'passed',
      detail: trimmed.split('\n').slice(-1)[0] ?? '',
      output: trimmed,
    });
  }

  const local = localStep(options);
  if (local && steps.every((s) => s.status !== 'failed')) {
    const result = run(local.command, { local: true });
    const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
    const trimmed = combined.trim();
    const passed = result.status === 0 && local.expect.test(combined);
    steps.push({
      id: local.id,
      title: local.title,
      status: passed ? 'passed' : 'failed',
      detail: trimmed.split('\n').slice(-1)[0] ?? '',
      ...(passed ? { output: trimmed } : {}),
    });
  }

  return steps;
}

/** Read a custodian transcript and confirm it names that custodian. */
export function readCustodian({ name, file }) {
  let body;
  try {
    body = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return { ok: false, detail: `cannot read ${file}: ${error.code ?? error.message}` };
  }
  const match = body.match(MARKERS.escrow);
  if (!match) return { ok: false, detail: `${file} has no ESCROW_VERIFY_PASS line` };
  if (match[1] !== name) {
    return { ok: false, detail: `${file} verifies custodian "${match[1]}", not "${name}"` };
  }
  return { ok: true, detail: match[0].trim() };
}

/**
 * Write the evidence files. A file is written only when its marker was observed in
 * real output this run — there is no code path here that writes a placeholder.
 */
export function writeEvidence({ steps, custodians, outputs = {}, dir = EVIDENCE_DIR }) {
  fs.mkdirSync(dir, { recursive: true });
  const written = [];
  const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
  const textOf = (id) => outputs[id] ?? byId[id]?.output ?? byId[id]?.detail ?? '';

  const put = (file, body) => {
    fs.writeFileSync(path.join(dir, file), body, { mode: 0o600 });
    written.push(file);
  };

  if (byId['archive-verify']?.status === 'passed' && byId.drill?.status === 'passed') {
    put(
      'host-restore-drill.txt',
      [
        '# Collected by scripts/ops/close-blockers-remote.mjs',
        `# at ${new Date().toISOString()}`,
        '',
        '## newest real archive authenticated (verify-remote)',
        textOf('archive-verify'),
        '## restore drill on the host',
        textOf('drill'),
      ].join('\n'),
    );
  }

  if (byId['induced-failure']?.status === 'passed') {
    put(
      'host-alert-proof.txt',
      ['# Collected by scripts/ops/close-blockers-remote.mjs', '', textOf('induced-failure')].join('\n'),
    );
  }

  if (byId['runner-isolation']?.status === 'passed') {
    put(
      'host-runner-isolation.txt',
      ['# Collected by scripts/ops/close-blockers-remote.mjs', '', textOf('runner-isolation')].join('\n'),
    );
  }

  if (byId['staging-smoke']?.status === 'passed') {
    put('host-staging-smoke.txt', ['# Collected by scripts/ops/close-blockers-remote.mjs', '', textOf('staging-smoke')].join('\n'));
  }

  for (const custodian of custodians) {
    const result = readCustodian(custodian);
    if (result.ok) {
      put(`escrow-${custodian.name}.txt`, `# custodian ${custodian.name}\n${result.detail}\n`);
    }
  }

  return written;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
    options.custodians = parseCustodians(options.custodians);
  } catch (error) {
    process.stderr.write(`CLOSE_BLOCKERS_USAGE: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(
      'usage: close-blockers-remote.mjs --host deploy@hel1-01 [--install] [--staging-url URL]\n' +
        '         [--api-key-env VAR] [--custodian name=path]... [--execute] [--json]\n',
    );
    return 0;
  }
  if (!options.host) {
    process.stderr.write('CLOSE_BLOCKERS_USAGE: --host is required (e.g. deploy@hel1-01)\n');
    return 2;
  }
  if (options.custodians.length < 2) {
    process.stderr.write(
      'CLOSE_BLOCKERS_USAGE: two --custodian name=path entries are required; one transcript cannot demonstrate two custodians\n',
    );
    return 2;
  }

  const run = (command, meta = {}) => {
    if (!options.execute) {
      return { status: 0, stdout: `[dry-run] ${meta.local ? 'local' : 'ssh ' + options.host}: ${command}`, stderr: '' };
    }
    if (meta.local) {
      const parts = command.split(' ');
      return spawnSync(parts[0], parts.slice(1), { cwd: ROOT, encoding: 'utf8' });
    }
    return spawnSync('ssh', [options.host, command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  };

  const steps = runCeremony(options, run, { dryRun: !options.execute });

  if (!options.execute) {
    process.stdout.write('== plan (dry run; add --execute) ==\n\n');
    for (const step of steps) process.stdout.write(`${step.status.padEnd(8)} ${step.id.padEnd(16)} ${step.title}\n`);
    process.stdout.write('\nNothing was executed and no evidence was written.\nCLOSE_BLOCKERS_DRYRUN\n');
    return 0;
  }

  const failed = steps.filter((s) => s.status === 'failed');
  const outputs = Object.fromEntries(steps.map((s) => [s.id, s.output ?? s.detail]));

  if (failed.length) {
    for (const step of failed) process.stderr.write(`CLOSE_BLOCKERS_STEP_FAILED ${step.id}: ${step.detail}\n`);
    process.stdout.write('CLOSE_BLOCKERS_INCOMPLETE — no evidence written for the failed step\n');
    return 1;
  }

  const written = writeEvidence({ steps, custodians: options.custodians, outputs });
  for (const file of written) process.stdout.write(`wrote docs/evidence/${file}\n`);

  const verify = spawnSync(process.execPath, [path.join(HERE, 'blocker-status.mjs')], { cwd: ROOT, encoding: 'utf8' });
  process.stdout.write(verify.stdout ?? '');
  process.stdout.write('CLOSE_BLOCKERS_DONE\n');
  return verify.status ?? 1;
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('close-blockers-remote.mjs');
if (invokedDirectly) process.exitCode = main();
