#!/usr/bin/env node
'use strict';
/**
 * Alert sink.
 *
 * `docs/RUNTIME-BACKUP-OPERATIONS.md` says "minimal sink (anything works)" and
 * shows a two-line shell script. The problem with "anything works" is that
 * nothing gets installed: BL-020 recorded that no alert sink was wired at all,
 * three weeks after the incident that was *caused* by silence. This is the thing
 * that gets installed.
 *
 * It reads one JSON event per line from stdin (the contract every ops script
 * already emits), and:
 *
 *   1. Validates it. A malformed event is a failure of the *alerting path*, which
 *      must not be swallowed — the whole point is that silence is the bug.
 *   2. Redacts anything that looks like a secret before it touches disk or a
 *      webhook. Alerts leave the host; a key path is fine, a key value is not.
 *   3. Appends one JSON line to a 0600 file. Append-only, never truncating, so a
 *      sink restart cannot destroy the history that explains an outage.
 *   4. Optionally forwards events at or above --min-severity to --forward-command.
 *      A forwarding failure is reported but does not lose the local record.
 *
 * Usage:
 *   node scripts/ops/alert-sink.cjs --jsonl PATH
 *     [--forward-command CMD] [--min-severity critical|warning|info]
 *     [--dry-run] [--now ISO8601]
 *
 *   printf '%s\n' "$EVENT" | node scripts/ops/alert-sink.cjs --jsonl /var/log/grants-alerts.jsonl
 *
 * Exit codes: 0 = every event accepted; 1 = an event was rejected or forwarding
 * failed; 2 = usage error.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const SEVERITIES = ['info', 'warning', 'critical'];
/** Events emitted by scripts/ops/* today. Unknown names are still recorded, flagged. */
const KNOWN_EVENTS = new Set([
  'backup_failed',
  'backup_verification_failed',
  'backup_missing_or_stale',
  'backup_record_count_collapsed',
  'backup_retention_anomaly',
  'backup_retention_failed',
  'offhost_backup_failed',
  'offhost_backup_stale',
  'unit_failed',
]);

/** Keys whose *values* must never leave the host. Matching is on the key name. */
const SECRET_KEY_PATTERN = /(passphrase|password|secret|token|private[_-]?key|api[_-]?key|credential)/i;

function usage(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

function parseArgs(argv) {
  const options = { jsonl: undefined, forwardCommand: undefined, minSeverity: 'critical', dryRun: false, now: undefined };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) throw usage(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--jsonl') options.jsonl = take(arg, ++i);
    else if (arg === '--forward-command') options.forwardCommand = take(arg, ++i);
    else if (arg === '--min-severity') options.minSeverity = take(arg, ++i);
    else if (arg === '--now') options.now = take(arg, ++i);
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw usage(`unknown option ${arg}`);
  }
  if (options.minSeverity && !SEVERITIES.includes(options.minSeverity)) {
    throw usage(`--min-severity must be one of ${SEVERITIES.join(', ')}`);
  }
  return options;
}

/**
 * Recursively replace secret-looking values. Arrays and nested objects are walked
 * because a future event may carry a config dump; redacting only the top level
 * would silently leak the nested copy.
 */
function redact(value, depth = 0) {
  if (depth > 8) return '[depth-limit]';
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, inner] of Object.entries(value)) {
      out[key] = SECRET_KEY_PATTERN.test(key) ? '[redacted]' : redact(inner, depth + 1);
    }
    return out;
  }
  return value;
}

/** Normalise one parsed object into the record that will be stored. */
function normalise(event, { now }) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return { ok: false, reason: 'event is not a JSON object' };
  }
  if (typeof event.event !== 'string' || !event.event) {
    return { ok: false, reason: 'event has no "event" name' };
  }
  const severity = typeof event.severity === 'string' ? event.severity : 'unknown';
  return {
    ok: true,
    record: {
      ...redact(event),
      severity,
      known: KNOWN_EVENTS.has(event.event),
      receivedAt: now,
      host: safeHostname(),
    },
  };
}

function safeHostname() {
  try {
    return require('os').hostname();
  } catch {
    return 'unknown';
  }
}

function severityRank(severity) {
  const index = SEVERITIES.indexOf(severity);
  return index === -1 ? SEVERITIES.length : index;
}

function shouldForward(severity, minSeverity) {
  // An unknown severity is forwarded: under-alerting is the failure mode this
  // whole subsystem exists to prevent.
  if (severityRank(severity) === SEVERITIES.length) return true;
  return severityRank(severity) >= severityRank(minSeverity);
}

function appendLine(file, line) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.appendFileSync(file, `${line}\n`, { mode: 0o600 });
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`ALERT_SINK_USAGE: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write('usage: alert-sink.cjs --jsonl PATH [--forward-command CMD] [--min-severity S] [--dry-run]\n');
    return 0;
  }
  if (!options.jsonl) {
    process.stderr.write('ALERT_SINK_USAGE: --jsonl PATH is required\n');
    return 2;
  }

  const now = options.now || new Date().toISOString();
  const input = fs.readFileSync(0, 'utf8');
  const lines = input.split('\n').map((l) => l.trim()).filter(Boolean);

  if (lines.length === 0) {
    // No event is not "nothing to do" — a sink invoked with no input means the
    // caller thinks it reported something and did not.
    process.stderr.write('ALERT_SINK_FAIL: no input on stdin\n');
    return 1;
  }

  let failed = false;
  for (const line of lines) {
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      process.stderr.write(`ALERT_SINK_FAIL: not JSON: ${line.slice(0, 200)}\n`);
      failed = true;
      continue;
    }

    const result = normalise(parsed, { now });
    if (!result.ok) {
      process.stderr.write(`ALERT_SINK_FAIL: ${result.reason}\n`);
      failed = true;
      continue;
    }

    const record = result.record;
    const serialised = JSON.stringify(record);

    if (options.dryRun) {
      process.stdout.write(`ALERT_SINK_DRYRUN ${serialised}\n`);
    } else {
      try {
        appendLine(options.jsonl, serialised);
      } catch (error) {
        process.stderr.write(`ALERT_SINK_FAIL: cannot write ${options.jsonl}: ${error.message}\n`);
        failed = true;
        continue;
      }
      process.stdout.write(`ALERT_SINK_ACCEPTED ${record.event} ${record.severity}\n`);
    }

    if (!record.known) {
      process.stderr.write(`ALERT_SINK_NOTE: unknown event name "${record.event}" recorded as known=false\n`);
    }

    if (options.forwardCommand && shouldForward(record.severity, options.minSeverity)) {
      const forwarded = spawnSync(options.forwardCommand, {
        shell: true,
        input: `${serialised}\n`,
        encoding: 'utf8',
      });
      if (forwarded.status !== 0) {
        // The local record survives; only delivery is lost. Reported as failure so
        // a monitoring rule on the sink itself catches a dead pager.
        const detail = (forwarded.stderr || '').trim().split('\n')[0] || `exit ${forwarded.status}`;
        process.stderr.write(`ALERT_SINK_FORWARD_FAIL: ${detail}\n`);
        failed = true;
      }
    }
  }

  return failed ? 1 : 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = { redact, normalise, shouldForward, severityRank, KNOWN_EVENTS, SECRET_KEY_PATTERN };
