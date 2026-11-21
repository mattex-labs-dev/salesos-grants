/** T-031: runtime state must fail loudly, recover safely and serialize mutations. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  RUNTIME_STATE_VERSION,
  RuntimeStateError,
  getApplication,
  loadRuntime,
  loadSeedCompanies,
  listDispatchLog,
  recordDispatch,
  recoverRuntime,
  saveRuntime,
  upsertApplication,
  upsertCompany,
  upsertWebhook,
} from '../lib/persist.js';
import { createServer } from '../lib/api/server.js';

const persistModule = fileURLToPath(new URL('../lib/persist.js', import.meta.url));

async function withRuntimeDir(run) {
  const previous = process.env.SALESOS_GRANTS_RUNTIME_DIR;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesos-persist-'));
  process.env.SALESOS_GRANTS_RUNTIME_DIR = dir;
  try {
    await run(dir);
  } finally {
    if (previous === undefined) delete process.env.SALESOS_GRANTS_RUNTIME_DIR;
    else process.env.SALESOS_GRANTS_RUNTIME_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function state(companies = []) {
  return {
    version: RUNTIME_STATE_VERSION,
    companies,
    applications: [],
    webhooks: [],
    dispatchLog: [],
  };
}

function application(overrides = {}) {
  return {
    id: 'app-overlap',
    companyId: 'example-sme',
    grantId: 'eurostars',
    status: 'drafting',
    notes: 'initial',
    lang: 'sv',
    createdAt: '2026-09-07T00:00:00.000Z',
    updatedAt: '2026-09-07T00:00:00.000Z',
    ...overrides,
  };
}

function assertNoWriteDebris(dir) {
  const debris = fs.readdirSync(dir).filter((name) => name.includes('.tmp-') || name.endsWith('.lock'));
  assert.deepEqual(debris, []);
}

function runChild(script, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', script], {
      cwd: process.cwd(),
      env,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`child exited ${code}: ${stderr}`));
    });
  });
}

function requestJson(port, method, route, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: route,
      method,
      headers: { 'Content-Type': 'application/json' },
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

test('T-031: seed companies reject malformed JSON and duplicate identities', async () => {
  await withRuntimeDir((runtimeDir) => {
    const dataDir = path.join(runtimeDir, 'seed-data');
    const companyDir = path.join(dataDir, 'companies');
    fs.mkdirSync(companyDir, { recursive: true });
    fs.writeFileSync(path.join(companyDir, 'a.json'), JSON.stringify({ id: 'duplicate-seed', name: 'Seed A', country: 'SE' }), 'utf8');
    fs.writeFileSync(path.join(companyDir, 'b.json'), JSON.stringify({ id: 'duplicate-seed', name: 'Seed B', country: 'SE' }), 'utf8');
    assert.throws(
      () => loadSeedCompanies(dataDir),
      (error) => error instanceof RuntimeStateError && /duplicate company id/.test(error.message),
    );

    fs.writeFileSync(path.join(companyDir, 'b.json'), '{ malformed', 'utf8');
    assert.throws(
      () => loadSeedCompanies(dataDir),
      (error) => error instanceof RuntimeStateError && /malformed JSON/.test(error.message),
    );
  });
});

test('T-031: a missing state starts as an explicit empty v1 envelope', async () => {
  await withRuntimeDir((dir) => {
    fs.rmSync(dir, { recursive: true });
    assert.deepEqual(loadRuntime(), state());
    assert.equal(fs.existsSync(dir), false, 'a read must not create the runtime directory');
  });
});

test('runtime state rejects duplicate checklist item ids within one application', async () => {
  await withRuntimeDir((dir) => {
    const file = path.join(dir, 'state.json');
    fs.writeFileSync(file, JSON.stringify({
      version: 1,
      companies: [],
      applications: [{
        id: 'app-1',
        companyId: 'example-sme',
        grantId: 'eurostars',
        status: 'identified',
        lang: 'sv',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        checklist: [
          { id: 'dup', done: false, label: { sv: 'Ett', en: 'One' } },
          { id: 'dup', done: true, label: { sv: 'Två', en: 'Two' } },
        ],
      }],
      webhooks: [],
    }), 'utf8');
    assert.throws(() => loadRuntime(), /checklist\[1\]\.id duplicates an earlier checklist item id/);
  });
});

test('T-031: an unversioned legacy state loads and upgrades on its next mutation', async () => {
  await withRuntimeDir((dir) => {
    const file = path.join(dir, 'state.json');
    fs.writeFileSync(file, JSON.stringify({ companies: [], applications: [], webhooks: [] }), 'utf8');

    assert.equal(loadRuntime().version, 1);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).version, undefined, 'read alone does not rewrite user data');

    upsertCompany({ id: 'legacy-company', name: 'Legacy Company', country: 'SE' });
    const persisted = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(persisted.version, 1);
    assert.equal(persisted.companies[0].id, 'legacy-company');
    assertNoWriteDebris(dir);
  });
});

test('T-031: malformed or structurally invalid state never becomes an empty pipeline', async () => {
  await withRuntimeDir((dir) => {
    const file = path.join(dir, 'state.json');
    const malformed = '{ "companies": [';
    fs.writeFileSync(file, malformed, 'utf8');

    assert.throws(
      () => loadRuntime(),
      (error) => error instanceof RuntimeStateError &&
        error.code === 'RUNTIME_STATE_CORRUPT' &&
        error.recoveryAvailable === false,
    );
    assert.throws(
      () => upsertCompany({ id: 'must-not-overwrite', name: 'No', country: 'SE' }),
      /malformed JSON/,
    );
    assert.equal(fs.readFileSync(file, 'utf8'), malformed, 'a failed mutation preserves corrupt evidence');

    fs.writeFileSync(file, JSON.stringify({ version: 1, companies: [], applications: 'wrong', webhooks: [] }), 'utf8');
    assert.throws(() => loadRuntime(), /applications must be an array/);

    fs.writeFileSync(file, JSON.stringify({
      version: 1,
      companies: [],
      applications: [application({ id: 'duplicate-a' }), application({ id: 'duplicate-b' })],
      webhooks: [],
    }), 'utf8');
    assert.throws(() => loadRuntime(), /duplicates companyId \+ grantId/);
    assertNoWriteDebris(dir);
  });
});

test('T-031: direct persistence mutators validate records outside the HTTP boundary', async () => {
  await withRuntimeDir(() => {
    assert.throws(
      () => upsertApplication(application({ status: 'not-a-status' })),
      /applications\[0\]\.status is unsupported/,
    );
    assert.throws(
      () => upsertApplication(application({ requestedSEK: -1 })),
      /requestedSEK must be a finite non-negative number/,
    );
    assert.throws(
      () => upsertWebhook({ id: 'bad-hook', url: 'file:///tmp/hook', thresholdDays: 14, createdAt: new Date().toISOString() }),
      /absolute http\(s\) URL/,
    );
    assert.deepEqual(loadRuntime().applications, []);
    assert.deepEqual(loadRuntime().webhooks, []);
  });
});

test('T-031: the API surfaces corrupt state as 500 without overwriting evidence', async () => {
  await withRuntimeDir(async (dir) => {
    const file = path.join(dir, 'state.json');
    const malformed = '{definitely broken';
    fs.writeFileSync(file, malformed, 'utf8');
    const server = createServer({});
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const response = await requestJson(server.address().port, 'GET', '/v1/applications', undefined);
      assert.equal(response.status, 500);
      assert.match(response.body.error, /malformed JSON/);
      assert.equal(fs.readFileSync(file, 'utf8'), malformed);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

test('T-031: unsupported versions fail explicitly instead of being guessed', async () => {
  await withRuntimeDir((dir) => {
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({
      version: 99,
      companies: [],
      applications: [],
      webhooks: [],
    }), 'utf8');
    assert.throws(
      () => loadRuntime(),
      (error) => error instanceof RuntimeStateError && error.code === 'RUNTIME_STATE_UNSUPPORTED',
    );
    assertNoWriteDebris(dir);
  });
});

test('T-031: a rejected write leaves both primary and recovery copy byte-identical', async () => {
  await withRuntimeDir((dir) => {
    saveRuntime(state([{ id: 'safe', name: 'Safe State', country: 'SE' }]));
    const file = path.join(dir, 'state.json');
    const backup = `${file}.bak`;
    const before = fs.readFileSync(file, 'utf8');
    const backupBefore = fs.readFileSync(backup, 'utf8');

    assert.throws(() => saveRuntime({
      version: 1,
      companies: [{ id: 'invalid-without-name', country: 'SE' }],
      applications: [],
      webhooks: [],
    }), /companies\[0\]\.name/);
    assert.equal(fs.readFileSync(file, 'utf8'), before);
    assert.equal(fs.readFileSync(backup, 'utf8'), backupBefore);
    assertNoWriteDebris(dir);
  });
});

test('T-031: runtime state directories and documents are private to the service user', async () => {
  await withRuntimeDir((dir) => {
    // Existing volume permissions must be tightened too; mkdir mode only applies
    // when the directory is created for the first time.
    fs.chmodSync(dir, 0o755);
    saveRuntime(state());

    assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(dir, 'state.json')).mode & 0o777, 0o600);
    assert.equal(fs.statSync(path.join(dir, 'state.json.bak')).mode & 0o777, 0o600);
    assertNoWriteDebris(dir);
  });
});

test('T-031: a corrupt primary advertises and restores its validated backup explicitly', async () => {
  await withRuntimeDir((dir) => {
    const first = { id: 'first-good', name: 'First Good', country: 'SE' };
    const second = { id: 'second-good', name: 'Second Good', country: 'SE' };
    saveRuntime(state([first]));
    saveRuntime(state([first, second]));

    const file = path.join(dir, 'state.json');
    fs.writeFileSync(file, '{broken after successful writes', 'utf8');
    assert.throws(
      () => loadRuntime(),
      (error) => error instanceof RuntimeStateError &&
        error.code === 'RUNTIME_STATE_CORRUPT' &&
        error.recoveryAvailable === true &&
        /recoverRuntime/.test(error.message),
    );

    const recovered = recoverRuntime();
    assert.deepEqual(recovered.companies.map((company) => company.id), ['first-good']);
    assert.deepEqual(loadRuntime(), recovered);
    assert.throws(
      () => recoverRuntime(),
      (error) => error instanceof RuntimeStateError && error.code === 'RUNTIME_STATE_RECOVERY_NOT_NEEDED',
    );

    fs.unlinkSync(file);
    assert.throws(
      () => loadRuntime(),
      (error) => error instanceof RuntimeStateError && error.code === 'RUNTIME_STATE_RECOVERY_REQUIRED',
    );
    assert.deepEqual(recoverRuntime().companies.map((company) => company.id), ['first-good']);
    assertNoWriteDebris(dir);
  });
});

test('T-031: overlapping cross-process upserts retain every distinct record', async () => {
  await withRuntimeDir(async (dir) => {
    const workers = 20;
    await Promise.all(Array.from({ length: workers }, (_, index) => {
      const script = `const p=require(${JSON.stringify(persistModule)});p.upsertCompany({id:'parallel-${index}',name:'Parallel ${index}',country:'SE'});`;
      return runChild(script, { ...process.env, SALESOS_GRANTS_RUNTIME_DIR: dir });
    }));

    const loaded = loadRuntime();
    assert.equal(loaded.companies.length, workers);
    assert.deepEqual(
      loaded.companies.map((company) => company.id).sort(),
      Array.from({ length: workers }, (_, index) => `parallel-${index}`).sort(),
    );
    assertNoWriteDebris(dir);
  });
});

test('T-037: a lock left by a dead process is stolen instead of blocking waiters', async () => {
  await withRuntimeDir(async (dir) => {
    const lock = path.join(dir, 'state.json.lock');
    // Simulate a crash: a child records itself as the lock owner and exits without releasing.
    await runChild(
      `const fs = require('fs'); fs.writeFileSync(${JSON.stringify(lock)}, JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }));`,
      { ...process.env, SALESOS_GRANTS_RUNTIME_DIR: dir },
    );
    assert.ok(fs.existsSync(lock), 'the dead owner must leave its lock behind');

    // The young lock names a dead pid, so the waiter must steal it (not wait out
    // LOCK_STALE_MS or time out with RUNTIME_STATE_LOCKED).
    upsertCompany({ id: 'after-crash', name: 'After Crash', country: 'SE' });

    const loaded = loadRuntime();
    assert.equal(loaded.companies.length, 1);
    assert.equal(loaded.companies[0].id, 'after-crash');
    assertNoWriteDebris(dir);
  });
});

test('T-037: a lock owned by a live process is never stolen', async () => {
  await withRuntimeDir(async (dir) => {
    const lock = path.join(dir, 'state.json.lock');
    const marker = path.join(dir, 'waiter-started');
    // This live test process is the lock owner.
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }));
    const child = spawn(process.execPath, ['-e',
      `const fs = require('fs'); fs.writeFileSync(${JSON.stringify(marker)}, '');`
      + `const p = require(${JSON.stringify(persistModule)});`
      + `p.upsertCompany({ id: 'blocked-waiter', name: 'Blocked Waiter', country: 'SE' });`,
    ], { cwd: process.cwd(), env: { ...process.env, SALESOS_GRANTS_RUNTIME_DIR: dir }, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const exited = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('exit', (code) => resolve(code));
    });
    try {
      const startedBy = Date.now() + 10_000;
      while (!fs.existsSync(marker)) {
        if (Date.now() > startedBy) throw new Error('waiter child never started');
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      // Give the waiter many acquisition attempts (it rechecks every ~10 ms).
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert.equal(JSON.parse(fs.readFileSync(lock, 'utf8')).pid, process.pid,
        "a live owner's lock must survive every steal attempt");
      assert.equal(child.exitCode, null, 'the waiter must still be waiting, not crashed');
      // Release the lock the way the owner would; the waiter must then proceed.
      fs.unlinkSync(lock);
      assert.equal(await exited, 0, `waiter child failed: ${stderr}`);
      assert.deepEqual(
        loadRuntime().companies.map((company) => company.id),
        ['blocked-waiter'],
      );
      assertNoWriteDebris(dir);
    } finally {
      if (child.exitCode === null) child.kill('SIGKILL');
    }
  });
});

test('T-031: overlapping API patches merge against latest state inside the lock', async () => {
  await withRuntimeDir(async (dir) => {
    upsertApplication(application());
    const server = createServer({});
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      let resolveSlow;
      let rejectSlow;
      const slowResponse = new Promise((resolve, reject) => {
        resolveSlow = resolve;
        rejectSlow = reject;
      });
      const slow = http.request({
        host: '127.0.0.1',
        port,
        path: '/v1/applications/app-overlap',
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      }, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => resolveSlow({ status: res.statusCode, body: JSON.parse(data) }));
      });
      slow.on('error', rejectSlow);
      slow.write('{'); // Start handling, but hold the body open around another request.
      await new Promise((resolve) => setTimeout(resolve, 40));

      const fast = await requestJson(port, 'PATCH', '/v1/applications/app-overlap', { notes: 'from-fast-patch' });
      assert.equal(fast.status, 200);
      slow.end('"status":"submitted"}');
      const finishedSlow = await slowResponse;
      assert.equal(finishedSlow.status, 200);

      const final = getApplication('app-overlap');
      assert.ok(final);
      assert.equal(final.status, 'submitted');
      assert.equal(final.notes, 'from-fast-patch', 'the slow status patch must not restore stale notes');
      assertNoWriteDebris(dir);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

/* --- T-044: dispatch dedup log --- */

test('T-044: the dispatch log persists delivered keys and survives a reload', async () => {
  await withRuntimeDir(() => {
    assert.deepEqual(listDispatchLog(), [], 'a legacy/empty state has no history');
    const log = recordDispatch(['h1\u0000g1\u00002026-10-01'], 'h1', new Date('2026-09-11T12:00:00.000Z'));
    assert.equal(log.length, 1);
    assert.equal(log[0].hookId, 'h1');
    assert.equal(log[0].sentAt, '2026-09-11T12:00:00.000Z');

    const reloaded = JSON.parse(
      fs.readFileSync(path.join(process.env.SALESOS_GRANTS_RUNTIME_DIR, 'state.json'), 'utf8'),
    );
    assert.deepEqual(reloaded.dispatchLog, log, 'the log is written to disk, not kept in memory');
    assert.deepEqual(listDispatchLog(), log);
  });
});

test('T-044: recording the same key twice does not duplicate it', async () => {
  await withRuntimeDir(() => {
    recordDispatch(['k1', 'k2'], 'h1');
    const again = recordDispatch(['k2', 'k3'], 'h1');
    assert.deepEqual(again.map((e) => e.key), ['k1', 'k2', 'k3']);
  });
});

test('T-044: an empty recording leaves the state untouched', async () => {
  await withRuntimeDir((dir) => {
    recordDispatch([], 'h1');
    assert.equal(fs.existsSync(path.join(dir, 'state.json')), false, 'no write for a no-op');
  });
});

test('T-044: a corrupt dispatch log fails loudly instead of being dropped', async () => {
  await withRuntimeDir((dir) => {
    fs.writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({
        version: RUNTIME_STATE_VERSION,
        companies: [],
        applications: [],
        webhooks: [],
        dispatchLog: [{ hookId: 'h1', sentAt: '2026-09-11T12:00:00.000Z' }],
      }),
      'utf8',
    );
    assert.throws(() => loadRuntime(), /dispatchLog\[0\]\.key must be a non-empty string/);
  });
});
