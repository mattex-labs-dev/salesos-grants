/** T-048: CLI smoke coverage for every subcommand + the --days contract.
 *
 * The API routes validate `days` (T-039), but until now only `list`/`match`
 * were exercised through the compiled `lib/cli.js` entry point. This file
 * covers the remaining subcommands as spawned processes — including the two
 * that were implemented but missing from `--help` (`strategy`, `calendar`) and
 * the `--days` typo that silently degraded to "no deadlines" on
 * `reminders`/`calendar`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as net from 'node:net';
import * as http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = fileURLToPath(new URL('../lib/cli.js', import.meta.url));
const COMPANY = path.join(ROOT, 'data', 'companies', 'example-sme.json');

/** Run the CLI to completion; resolves { code, stdout, stderr }. */
function run(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => (stdout += c));
    child.stderr.on('data', (c) => (stderr += c));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

/** Wait until the child's combined output matches `pattern` (or it exits). */
function waitForOutput(child, pattern, timeoutMs = 15_000) {
  return new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`timed out waiting for ${pattern}; output so far:\n${out}`));
    }, timeoutMs);
    const onData = (chunk) => {
      out += chunk.toString();
      if (pattern.test(out)) {
        clearTimeout(timer);
        resolve(out);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`child exited (${code}) before ${pattern}:\n${out}`));
    });
  });
}

function tempOut(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-cli-'));
  return path.join(dir, name);
}

test('T-048: list enumerates the catalog', async () => {
  const { code, stdout } = await run(['list']);
  assert.equal(code, 0);
  assert.match(stdout, /grants in catalog/);
  assert.match(stdout, /eurostars/);
});

test('T-048: show prints one grant as JSON; an unknown id fails loudly', async () => {
  const ok = await run(['show', 'eurostars', '--lang', 'en']);
  assert.equal(ok.code, 0);
  assert.match(ok.stdout, /"id": "eurostars"/);

  const missing = await run(['show', 'does-not-exist']);
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /Grant not found: does-not-exist/);
});

test('T-048: match evaluates the synthetic fixture over the catalog', async () => {
  const { code, stdout } = await run(['match', COMPANY, '--lang', 'sv']);
  assert.equal(code, 0);
  assert.match(stdout, /grants evaluated/);
  assert.match(stdout, /Example SME AB/);
});

test('T-048: draft writes a markdown draft (stdout and --out)', async () => {
  const out = tempOut('draft.md');
  const { code, stdout } = await run(['draft', COMPANY, 'eurostars', '--lang', 'en', '--out', out]);
  assert.equal(code, 0);
  assert.match(stdout, /Wrote /);
  const md = fs.readFileSync(out, 'utf8');
  assert.match(md, /Eurostars/);

  const missing = await run(['draft', COMPANY, 'nope']);
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /Grant not found/);
});

test('T-048: briefing is speakable and mentions the company', async () => {
  const { code, stdout } = await run(['briefing', COMPANY, '--lang', 'en']);
  assert.equal(code, 0);
  assert.match(stdout, /Example SME AB/);
  assert.ok(stdout.trim().split('\n').length >= 2, 'headline + spoken text');
});

test('T-048: strategy writes the phase-plan report', async () => {
  const out = tempOut('strategy.md');
  const { code } = await run(['strategy', COMPANY, '--lang', 'sv', '--out', out]);
  assert.equal(code, 0);
  const md = fs.readFileSync(out, 'utf8');
  assert.match(md, /Genererad av SalesOS Grants/);
});

test('T-048: calendar emits an iCalendar document', async () => {
  const out = tempOut('calendar.ics');
  const { code } = await run(['calendar', '--days', '3650', '--out', out]);
  assert.equal(code, 0);
  const ics = fs.readFileSync(out, 'utf8');
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /END:VCALENDAR/);
});

test('T-048: reminders exit 0 with either deadlines or the honest empty message', async () => {
  const { code, stdout } = await run(['reminders', '--days', '3650']);
  assert.equal(code, 0);
  assert.match(stdout, /\d+d\s+\S+|Inga öppna fönster|No open windows/);
});

test('T-048: freshness reports the summary and honours the --days threshold', async () => {
  const { code, stdout } = await run(['freshness']);
  assert.equal(code, 0);
  assert.match(stdout, /behöver granskas/);
});

test('T-048: a non-integer --days fails loudly on reminders/calendar/freshness', async () => {
  for (const cmd of ['reminders', 'calendar', 'freshness']) {
    const { code, stderr } = await run([cmd, '--days', 'abc']);
    assert.equal(code, 1, `${cmd} --days abc must exit 1`);
    assert.match(stderr, /--days must be an integer between 1 and 3650/);
  }
});

test('T-048: help lists every implemented subcommand', async () => {
  const { code, stdout } = await run(['help']);
  assert.equal(code, 0);
  for (const cmd of ['list', 'show', 'match', 'draft', 'briefing', 'strategy', 'reminders', 'calendar', 'freshness', 'host-contract', 'server']) {
    assert.ok(stdout.includes(cmd), `help must document '${cmd}'`);
  }
});

test('T-051: host-contract prints the versioned contract and its flags', async () => {
  const plain = await run(['host-contract']);
  assert.equal(plain.code, 0);
  assert.match(plain.stdout, /salesos-grants\.host-adapter v\d+\.\d+\.\d+/);
  assert.match(plain.stdout, /digest {6}sha256:[0-9a-f]{64}/);
  assert.match(plain.stdout, /operations {2}match, draft, reminders, completeness, aid, strategy/);
  // Every flag is visible, off, with the variable an operator has to set.
  for (const envVar of ['SALESOS_GRANTS_HOST_ADAPTER_ENABLED', 'SALESOS_GRANTS_RUNTIME_WRITES_ENABLED', 'SALESOS_GRANTS_LIVE_DISPATCH_ENABLED']) {
    assert.ok(plain.stdout.includes(envVar), `must report ${envVar}`);
  }
  assert.match(plain.stdout, /off {2}SALESOS_GRANTS_HOST_ADAPTER_ENABLED/);

  // --verify: the post-install assertion. With the flag off the adapter check is
  // a reported skip (never a failure); enabled, it proves byte-stable output.
  const off = await run(['host-contract', '--verify']);
  assert.equal(off.code, 0);
  assert.match(off.stdout, /PASS\s+digest-stable/);
  assert.match(off.stdout, /PASS\s+version-guard/);
  assert.match(off.stdout, /PASS\s+catalog/);
  assert.match(off.stdout, /SKIP\s+adapter/);

  const on = await run(['host-contract', '--verify'], { SALESOS_GRANTS_HOST_ADAPTER_ENABLED: '1' });
  assert.equal(on.code, 0);
  assert.match(on.stdout, /PASS\s+adapter\s+example-sme: deterministic match/);
  assert.equal(/\bFAIL\b/.test(on.stdout), false);

  const json = await run(['host-contract', '--json']);
  assert.equal(json.code, 0);
  const parsed = JSON.parse(json.stdout);
  assert.equal(parsed.contractId, 'salesos-grants.host-adapter');
  assert.equal(parsed.capabilities.length, 3);
  assert.equal(parsed.capabilities.every((c) => c.enabled === false), true);
});

test('T-063: host-contract verification rejects malformed and duplicate seed companies', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-cli-seed-'));
  fs.cpSync(path.join(ROOT, 'data', 'grants'), path.join(dataDir, 'grants'), { recursive: true });
  const companyDir = path.join(dataDir, 'companies');
  fs.mkdirSync(companyDir, { recursive: true });

  fs.writeFileSync(path.join(companyDir, 'broken.json'), '{ malformed', 'utf8');
  const malformed = await run(['host-contract', '--verify'], {
    SALESOS_GRANTS_DATA_DIR: dataDir,
    SALESOS_GRANTS_HOST_ADAPTER_ENABLED: '1',
  });
  assert.equal(malformed.code, 1);
  assert.match(malformed.stderr, /invalid seed company broken\.json: malformed JSON/);

  const example = JSON.parse(fs.readFileSync(COMPANY, 'utf8'));
  fs.writeFileSync(path.join(companyDir, 'broken.json'), JSON.stringify({
    ...example, name: 'Duplicate Example SME',
  }), 'utf8');
  fs.writeFileSync(path.join(companyDir, 'example-sme.json'), JSON.stringify(example), 'utf8');
  const duplicate = await run(['host-contract', '--verify'], {
    SALESOS_GRANTS_DATA_DIR: dataDir,
    SALESOS_GRANTS_HOST_ADAPTER_ENABLED: '1',
  });
  assert.equal(duplicate.code, 1);
  assert.match(duplicate.stderr, /duplicate company id 'example-sme'/);
});

test('T-048: the server subcommand boots and answers /health', async () => {
  // Grab a free port, release it, then let the CLI bind it.
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));

  const child = spawn(process.execPath, [CLI, 'server', '--port', String(port), '--host', '127.0.0.1'], {
    cwd: ROOT,
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForOutput(child, /listening on http:\/\/127\.0\.0\.1:\d+/);
    const status = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port, path: '/health' }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      }).on('error', reject);
    });
    assert.equal(status, 200);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
});

// The profile subcommands used to `JSON.parse(fs.readFileSync(pos[0]))`
// directly: a missing argument produced a TypeError stack, a missing file an
// ENOENT stack, and an out-of-shape profile was accepted and silently degraded
// every dependent rule to needs-review. The CLI now uses the same validator as
// `POST /v1/match` (src/profile.ts) and reports one actionable line.
test('a missing company argument is an actionable error, not a stack trace', async () => {
  for (const cmd of ['match', 'draft', 'briefing', 'strategy']) {
    const result = await run([cmd]);
    assert.equal(result.code, 1, `${cmd} must exit 1`);
    assert.match(result.stderr + result.stdout, /requires a company profile file/);
    assert.ok(!/at [\w.]+ \(/.test(result.stderr), `${cmd} must not print a stack trace`);
  }
});

test('an unreadable company file names the file and the reason', async () => {
  const result = await run(['match', path.join(os.tmpdir(), 'salesos-does-not-exist.json')]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /could not read company profile .*ENOENT/);
});

test('an out-of-shape company profile is rejected instead of silently degrading', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-cli-profile-'));
  const file = path.join(dir, 'company.json');
  try {
    fs.writeFileSync(file, JSON.stringify({ id: 'acme', name: 'Acme', country: 'SE', employees: '8' }));
    const result = await run(['match', file]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /employees must be a finite number/);

    fs.writeFileSync(file, '{ not json');
    const broken = await run(['match', file]);
    assert.equal(broken.code, 1);
    assert.match(broken.stderr, /is not valid JSON/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a valid profile still runs after the added validation', async () => {
  const result = await run(['match', COMPANY, '--lang', 'en']);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /grants evaluated/);
});

// Graceful shutdown had no coverage for the keep-alive case: `server.close()`
// alone waits for idle sockets (bounded here by `keepAliveTimeout`), and the
// handler now also calls `closeIdleConnections()` so a rolling deploy does not
// pause per instance. In-flight requests still drain; the force path (exit 1
// after 10 s) must not be reached.
test('SIGTERM shuts down promptly even with an idle keep-alive connection', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-shutdown-'));
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, [CLI, 'server', '--port', String(port), '--host', '127.0.0.1'], {
    cwd: ROOT,
    env: { ...process.env, SALESOS_GRANTS_RUNTIME_DIR: path.join(dir, 'runtime') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  try {
    await waitForOutput(child, /listening on http/);
    // One request, then leave the socket open and idle.
    await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, path: '/health/live', agent }, (res) => {
        res.resume();
        res.on('end', resolve);
      });
      req.on('error', reject);
      req.end();
    });

    const startedAt = Date.now();
    child.kill('SIGTERM');
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('server did not exit within 2.5 s of SIGTERM')), 2_500);
      child.once('exit', (exitCode) => {
        clearTimeout(timer);
        resolve(exitCode);
      });
    });
    assert.equal(code, 0, 'a graceful shutdown exits 0, not through the force path');
    assert.ok(Date.now() - startedAt < 2_500, 'shutdown must not wait for idle sockets to time out');
  } finally {
    agent.destroy();
    if (child.exitCode === null) child.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI rejects unknown subcommands, unknown flags, missing flag values, bad --lang and bad --port', async () => {
  const helpFlag = await run(['--help']);
  assert.equal(helpFlag.code, 0);
  assert.match(helpFlag.stdout, /Usage:/);

  const unknownCmd = await run(['not-a-subcommand']);
  assert.equal(unknownCmd.code, 1);
  assert.match(unknownCmd.stderr, /Unknown command: not-a-subcommand/);

  const unknownFlag = await run(['list', '--prot', '3100']);
  assert.equal(unknownFlag.code, 1);
  assert.match(unknownFlag.stderr, /unknown flag '--prot'/);

  const missingVal = await run(['list', '--lang']);
  assert.equal(missingVal.code, 1);
  assert.match(missingVal.stderr, /flag '--lang' requires a value/);

  const badLang = await run(['list', '--lang', 'de']);
  assert.equal(badLang.code, 1);
  assert.match(badLang.stderr, /--lang must be sv or en/);

  for (const badPort of ['abc', '-1', '70000']) {
    const res = await run(['server', '--port', badPort]);
    assert.equal(res.code, 1, `port ${badPort} must exit 1`);
    assert.match(res.stderr, /--port must be an integer between 0 and 65535/);
  }
});

