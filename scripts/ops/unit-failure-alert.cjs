#!/usr/bin/env node
'use strict';
/**
 * Turn a systemd unit failure into one alert event.
 *
 * Referenced by `OnFailure=grants-alert@%n.service`. It exists so that the failure
 * handler needs no shell: constructing the JSON with `printf ... | $ALERT_COMMAND`
 * is exactly the quoting class of bug that caused the 2026-10-23 incident in the
 * first place. Here the payload is built as an object and handed to the sink as a
 * string, so a unit name with a quote in it cannot break the pipeline.
 *
 * Usage:
 *   node scripts/ops/unit-failure-alert.cjs --unit grants-backup.service \
 *     --alert-command /usr/local/bin/grants-alert [--now ISO8601]
 *
 * Exit codes: 0 = delivered; 1 = delivery failed (journald still has the event
 * because the sink writes to stderr too); 2 = usage error.
 */
const { spawnSync } = require('child_process');

function usage(message) {
  const error = new Error(message);
  error.isUsage = true;
  return error;
}

function parseArgs(argv) {
  const options = { unit: undefined, alertCommand: undefined, now: undefined };
  const take = (flag, i) => {
    const value = argv[i];
    if (value === undefined || value.startsWith('--')) throw usage(`${flag} requires a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--unit') options.unit = take(arg, ++i);
    else if (arg === '--alert-command') options.alertCommand = take(arg, ++i);
    else if (arg === '--now') options.now = take(arg, ++i);
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw usage(`unknown option ${arg}`);
  }
  return options;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`UNIT_ALERT_USAGE: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write('usage: unit-failure-alert.cjs --unit NAME [--alert-command CMD]\n');
    return 0;
  }
  if (!options.unit) {
    process.stderr.write('UNIT_ALERT_USAGE: --unit is required\n');
    return 2;
  }

  const event = {
    event: 'unit_failed',
    severity: 'critical',
    service: 'salesos-grants',
    unit: options.unit,
    reason: 'systemd reported failure',
    at: options.now || new Date().toISOString(),
  };
  const line = JSON.stringify(event);

  // Always to stderr, so `journalctl -u grants-alert@...` shows it even when no
  // sink is configured. Silence was the original defect; it must not be possible
  // for this handler to be configured wrongly and produce nothing at all.
  process.stderr.write(`ALERT ${line}\n`);

  if (!options.alertCommand) {
    process.stderr.write('UNIT_ALERT_NOTE: no --alert-command configured; event is in the journal only\n');
    return 0;
  }

  const result = spawnSync(options.alertCommand, { shell: true, input: `${line}\n`, encoding: 'utf8' });
  if (result.status !== 0) {
    const detail = (result.stderr || '').trim().split('\n')[0] || `exit ${result.status}`;
    process.stderr.write(`ALERT_DELIVERY_FAIL: ${detail}\n`);
    return 1;
  }
  process.stderr.write(
    `ALERT_DELIVERED ${JSON.stringify({ event: event.event, severity: event.severity, unit: options.unit, delivered: true, at: new Date().toISOString() })}\n`,
  );
  process.stdout.write(`UNIT_ALERT_SENT ${options.unit}\n`);
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}
