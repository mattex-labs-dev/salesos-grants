#!/usr/bin/env node
'use strict';
/**
 * Host preflight — the checklist that turns "install the timers and hope" into
 * something that fails loudly before the first unattended night.
 *
 * BL-020's whole problem is that the code was finished and the *installation* was
 * never proven. Installing three timers against a host whose key file is 0644, or
 * whose alert command is a path that does not exist, produces exactly the outcome
 * that was already observed once: a unit that exits 1 into a journal nobody reads.
 *
 * So this runs before enabling the timers, and every check reports PASS / FAIL /
 * WARN / SKIP with the reason. WARN does not block installation; FAIL does, because
 * a wrong key or a missing sink is not something to discover at 02:30.
 *
 * `--root PREFIX` makes every path check relative to a prefix, which is how this is
 * tested in CI against a synthetic layout instead of only ever being run on the one
 * host where a mistake would matter.
 *
 * Usage:
 *   node scripts/ops/host-preflight.cjs [--root /] [--app-dir /opt/salesos-grants]
 *     [--env-file /etc/salesos-grants/backup.env] [--json]
 *
 * Exit codes: 0 = no FAIL; 1 = at least one FAIL; 2 = usage error.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const REQUIRED_ENV = [
  'GRANTS_RUNTIME_DIR',
  'GRANTS_SNAPSHOT_DIR',
  'GRANTS_KEY_FILE',
  'GRANTS_ALERT_COMMAND',
  'GRANTS_MAX_AGE_HOURS',
  'GRANTS_RETENTION_KEEP',
];
const REQUIRED_UNITS = [
  'grants-backup.service',
  'grants-backup.timer',
  'grants-freshness.service',
  'grants-freshness.timer',
  'grants-retention.service',
  'grants-retention.timer',
  'grants-alert@.service',
];
const PLACEHOLDER_PATTERNS = [/change-?me/i, /placeholder/i, /example/i, /^\.{3,}$/, /^x{8,}$/i];

function usage(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

function parseArgs(argv) {
  const options = { root: '/', appDir: '/opt/salesos-grants', envFile: '/etc/salesos-grants/backup.env', json: false };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) throw usage(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') options.root = take(arg, ++i);
    else if (arg === '--app-dir') options.appDir = take(arg, ++i);
    else if (arg === '--env-file') options.envFile = take(arg, ++i);
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw usage(`unknown option ${arg}`);
  }
  return options;
}

/** Parse a KEY=VALUE env file the way systemd's EnvironmentFile does: no export, no interpolation. */
function parseEnvFile(text) {
  const values = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const checks = [];
function record(id, title, status, detail) {
  checks.push({ id, title, status, detail });
}

function statOrNull(target) {
  try {
    return fs.statSync(target);
  } catch {
    return null;
  }
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`PREFLIGHT_USAGE: ${error.message}\n`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    process.stdout.write('usage: host-preflight.cjs [--root PREFIX] [--app-dir DIR] [--env-file FILE] [--json]\n');
    return;
  }

  const root = path.resolve(options.root);
  const inside = (p) => (path.isAbsolute(p) ? path.join(root, p) : path.join(root, p));
  const envPath = inside(options.envFile);

  // P-01 runtime
  const [major, minor] = process.versions.node.split('.').map(Number);
  const nodeOk = major > 20 || (major === 20 && minor >= 11);
  record('P-01', 'node >= 20.11', nodeOk ? 'pass' : 'fail', `running ${process.versions.node}`);

  // P-02 built application
  const entry = inside(path.join(options.appDir, 'lib/cli.js'));
  record(
    'P-02',
    'application is built (lib/cli.js)',
    statOrNull(entry) ? 'pass' : 'fail',
    statOrNull(entry) ? entry : `missing ${entry} — run npm ci && npm run build`,
  );

  // P-03 env file
  const envStat = statOrNull(envPath);
  let env = {};
  if (!envStat) {
    record('P-03', 'environment file present', 'fail', `missing ${envPath}`);
  } else {
    const mode = envStat.mode & 0o777;
    const readable = mode & 0o077;
    record(
      'P-03',
      'environment file present and not group/world readable',
      readable ? 'warn' : 'pass',
      `${envPath} mode ${mode.toString(8)}`,
    );
    try {
      env = parseEnvFile(fs.readFileSync(envPath, 'utf8'));
    } catch (error) {
      record('P-04', 'environment file parseable', 'fail', error.message);
    }
  }

  // P-04 required variables
  const missing = REQUIRED_ENV.filter((key) => !env[key]);
  record(
    'P-04',
    'all required variables defined',
    missing.length === 0 ? 'pass' : 'fail',
    missing.length ? `missing: ${missing.join(', ')}` : `${REQUIRED_ENV.length} variables`,
  );

  // P-05 key file — the check that most deserves to be a hard failure.
  if (env.GRANTS_KEY_FILE) {
    const keyPath = inside(env.GRANTS_KEY_FILE);
    const keyStat = statOrNull(keyPath);
    if (!keyStat) {
      record('P-05', 'key file exists', 'fail', `missing ${keyPath} — see runbook §3`);
    } else if (!keyStat.isFile()) {
      record('P-05', 'key file is a regular file', 'fail', `${keyPath} is not a regular file`);
    } else {
      const mode = keyStat.mode & 0o777;
      if (mode & 0o077) {
        record('P-05', 'key file is 0600', 'fail', `${keyPath} mode ${mode.toString(8)} — must be 0600`);
      } else if (keyStat.size !== 32) {
        record('P-05', 'key file is 32 bytes', 'fail', `${keyPath} is ${keyStat.size} bytes`);
      } else {
        const bytes = fs.readFileSync(keyPath);
        // A 32-byte file can still be 32 bytes of "changeme". Only inspect it as
        // text when it decodes as printable ASCII, which real key material does not.
        const printable = /^[\x20-\x7e]*$/.test(bytes.toString('latin1'));
        const isPlaceholder = printable && PLACEHOLDER_PATTERNS.some((re) => re.test(bytes.toString('utf8').trim()));
        if (isPlaceholder) {
          record('P-05', 'key file is not the placeholder', 'fail', `${keyPath} looks like a placeholder, not a key`);
        } else {
          record('P-06', 'key file is 32 raw bytes, mode 0600, not a placeholder', 'pass', `${keyPath}`);
        }
      }
    }
  } else {
    record('P-05', 'key file exists', 'skip', 'GRANTS_KEY_FILE not configured');
  }

  // P-07 snapshot directory
  if (env.GRANTS_SNAPSHOT_DIR) {
    const snapPath = inside(env.GRANTS_SNAPSHOT_DIR);
    const snapStat = statOrNull(snapPath);
    if (!snapStat || !snapStat.isDirectory()) {
      record('P-07', 'snapshot directory exists', 'fail', `missing ${snapPath} — see runbook §3`);
    } else {
      const mode = snapStat.mode & 0o777;
      record(
        'P-07',
        'snapshot directory is private',
        mode & 0o077 ? 'warn' : 'pass',
        `${snapPath} mode ${mode.toString(8)}`,
      );
      const manifest = path.join(snapPath, 'manifest.json');
      record(
        'P-08',
        'manifest present',
        statOrNull(manifest) ? 'pass' : 'warn',
        statOrNull(manifest) ? manifest : 'no manifest yet — expected before the first run',
      );
    }
  } else {
    record('P-07', 'snapshot directory exists', 'skip', 'GRANTS_SNAPSHOT_DIR not configured');
  }

  // P-09 runtime directory + whether the first backup needs --allow-empty.
  if (env.GRANTS_RUNTIME_DIR) {
    const runtimePath = inside(env.GRANTS_RUNTIME_DIR);
    const runtimeStat = statOrNull(runtimePath);
    if (!runtimeStat || !runtimeStat.isDirectory()) {
      record('P-09', 'runtime directory exists', 'fail', `missing ${runtimePath}`);
    } else {
      let files = [];
      try {
        files = fs.readdirSync(runtimePath).filter((f) => !f.startsWith('.'));
      } catch (error) {
        record('P-09', 'runtime directory readable', 'fail', error.message);
      }
      record(
        'P-09',
        'runtime directory readable',
        files.length ? 'pass' : 'warn',
        files.length ? `${files.length} entries` : 'empty — the first backup needs --allow-empty or real state',
      );
    }
  } else {
    record('P-09', 'runtime directory exists', 'skip', 'GRANTS_RUNTIME_DIR not configured');
  }

  // P-10 alert sink executable
  if (env.GRANTS_ALERT_COMMAND) {
    const command = env.GRANTS_ALERT_COMMAND.split(/\s+/)[0];
    const commandPath = inside(command);
    const commandStat = statOrNull(commandPath);
    if (!commandStat) {
      record('P-10', 'alert command exists', 'fail', `missing ${commandPath} — see runbook §5`);
    } else {
      record(
        'P-10',
        'alert command is executable',
        commandStat.mode & 0o111 ? 'pass' : 'fail',
        `${commandPath} mode ${(commandStat.mode & 0o777).toString(8)}`,
      );
    }
  } else {
    record('P-10', 'alert command exists', 'skip', 'GRANTS_ALERT_COMMAND not configured');
  }

  // P-11 unit files installed
  const unitDir = inside('/etc/systemd/system');
  const missingUnits = REQUIRED_UNITS.filter((unit) => !statOrNull(path.join(unitDir, unit)));
  record(
    'P-11',
    'systemd units installed',
    missingUnits.length === 0 ? 'pass' : 'warn',
    missingUnits.length ? `not installed: ${missingUnits.join(', ')}` : `${REQUIRED_UNITS.length} units`,
  );

  // P-12 unit enablement — only meaningful where systemd is actually running.
  const systemctl = (() => {
    try {
      return execFileSync('systemctl', ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      return null;
    }
  })();
  if (!systemctl) {
    record('P-12', 'timers enabled', 'skip', 'systemctl not available on this machine');
  } else if (root !== '/') {
    record('P-12', 'timers enabled', 'skip', `--root ${root} is a rehearsal; live systemd state not consulted`);
  } else {
    const notEnabled = [];
    for (const timer of REQUIRED_UNITS.filter((u) => u.endsWith('.timer'))) {
      try {
        const state = execFileSync('systemctl', ['is-enabled', timer], { encoding: 'utf8' }).trim();
        if (state !== 'enabled') notEnabled.push(`${timer}=${state}`);
      } catch {
        notEnabled.push(`${timer}=unknown`);
      }
    }
    record(
      'P-12',
      'timers enabled',
      notEnabled.length ? 'warn' : 'pass',
      notEnabled.length ? notEnabled.join(', ') : 'all enabled',
    );
  }

  // P-14: the node binary the units call must exist. The units hard-code
  // /usr/bin/node because systemd cannot be talked into a variable there.
  const unitNode = statOrNull(inside('/usr/bin/node'));
  record(
    'P-14',
    'the node binary the units exec exists',
    unitNode ? 'pass' : 'fail',
    unitNode ? '/usr/bin/node' : 'missing /usr/bin/node — the units would fail to start; install node there or edit ExecStart',
  );

  // P-15: ProtectSystem=strict makes the whole filesystem read-only, and systemd
  // does NOT expand ${...} in ReadWritePaths — it logs "path is not absolute,
  // ignoring" and the snapshot directory stays read-only. A backup then fails with
  // EROFS, so this checks the resolved literal actually contains the snapshot dir.
  if (env.GRANTS_SNAPSHOT_DIR && statOrNull(path.join(unitDir, 'grants-backup.service'))) {
    const readWrite = [];
    const collect = (file) => {
      const body = fs.readFileSync(file, 'utf8');
      for (const line of body.split('\n')) {
        const m = line.match(/^\s*ReadWritePaths=(.*)$/);
        if (m) readWrite.push(...m[1].trim().split(/\s+/).filter(Boolean));
      }
    };
    try {
      collect(path.join(unitDir, 'grants-backup.service'));
      const dropIn = path.join(unitDir, 'grants-backup.service.d');
      if (statOrNull(dropIn)) {
        for (const file of fs.readdirSync(dropIn).filter((f) => f.endsWith('.conf'))) {
          collect(path.join(dropIn, file));
        }
      }
    } catch (error) {
      record('P-15', 'snapshot directory is writable inside the sandbox', 'warn', error.message);
    }
    const covered = readWrite.includes(env.GRANTS_SNAPSHOT_DIR);
    record(
      'P-15',
      'snapshot directory is writable inside the sandbox',
      covered ? 'pass' : 'fail',
      covered
        ? `${env.GRANTS_SNAPSHOT_DIR} in ReadWritePaths`
        : `${env.GRANTS_SNAPSHOT_DIR} not in any ReadWritePaths — ProtectSystem=strict would make the backup fail with EROFS (systemd ignores ${'$'}{VAR} there; use a drop-in)`,
    );
  } else {
    record('P-15', 'snapshot directory is writable inside the sandbox', 'skip', 'units not installed yet');
  }

  // P-13 BL-019: docker daemon. Reported, never fatal — the backup path does not
  // need docker, but the image build does, and finding out here is cheaper.
  try {
    execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: ['ignore', 'pipe', 'pipe'] });
    record('P-13', 'docker daemon reachable', 'pass', 'daemon responded');
  } catch {
    record('P-13', 'docker daemon reachable', 'skip', 'not reachable — blocks image build (BL-019), not backups');
  }

  const failed = checks.filter((c) => c.status === 'fail');
  const warned = checks.filter((c) => c.status === 'warn');

  if (options.json) {
    // JSON mode emits exactly one document: a trailing human-readable line would
    // make the output unparseable for the caller that asked for JSON.
    process.stdout.write(
      `${JSON.stringify({ root, ok: failed.length === 0, checks, failed: failed.length, warned: warned.length }, null, 2)}\n`,
    );
    process.exitCode = failed.length ? 1 : 0;
    return;
  } else {
    for (const check of checks) {
      process.stdout.write(`${check.status.toUpperCase().padEnd(5)} ${check.id} ${check.title} — ${check.detail}\n`);
    }
  }

  if (failed.length) {
    process.stdout.write(`HOST_PREFLIGHT_FAIL ${failed.length} failure(s), ${warned.length} warning(s)\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`HOST_PREFLIGHT_PASS ${checks.length} checks, ${warned.length} warning(s)\n`);
}

if (require.main === module) main();

module.exports = { parseEnvFile, REQUIRED_ENV, REQUIRED_UNITS };
