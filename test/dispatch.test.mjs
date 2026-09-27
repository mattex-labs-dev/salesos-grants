/** T-015 remaining local scope: retry 429/5xx, no retry on 4xx other than 429. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as http from 'node:http';
import { fireDispatch, previewDispatch, reminderKey } from '../lib/engine/dispatch.js';
import { loadGrants } from '../lib/catalog.js';

const preview = {
  hookId: 'h1',
  url: 'http://example.test/hook',
  thresholdDays: 14,
  reminders: [{ grantId: 'interreg-oks' }],
  dedupKeys: ['h1\u0000interreg-oks\u0000'],
};

test('fireDispatch retries 429 then succeeds', async () => {
  const statuses = [429, 200];
  let n = 0;
  const fetchImpl = async () => {
    const status = statuses[n++] ?? 200;
    return { ok: status >= 200 && status < 300, status };
  };
  const out = await fireDispatch([preview], fetchImpl);
  assert.equal(n, 2);
  assert.equal(out[0].ok, true);
  assert.equal(out[0].status, 200);
});

test('fireDispatch does not retry 400', async () => {
  let n = 0;
  const fetchImpl = async () => {
    n++;
    return { ok: false, status: 400 };
  };
  const out = await fireDispatch([preview], fetchImpl);
  assert.equal(n, 1);
  assert.equal(out[0].ok, false);
  assert.equal(out[0].status, 400);
});

test('empty reminder list is 204 without fetch', async () => {
  let n = 0;
  const fetchImpl = async () => {
    n++;
    return { ok: true, status: 200 };
  };
  const out = await fireDispatch([{ ...preview, reminders: [] }], fetchImpl);
  assert.equal(n, 0);
  assert.equal(out[0].status, 204);
});

test('T-057: a checked address pins the connection and never follows a redirect', async () => {
  let receivedHost = '';
  let privateRedirectHits = 0;
  const receiver = http.createServer((req, res) => {
    receivedHost = String(req.headers.host);
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: '/private-after-redirect' });
      res.end();
      return;
    }
    if (req.url === '/private-after-redirect') privateRedirectHits++;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
  });
  await new Promise((resolve) => receiver.listen(0, '127.0.0.1', resolve));

  try {
    const port = receiver.address().port;
    const guard = async () => ({ allowed: true, addresses: ['127.0.0.1'] });
    const fetchImpl = async () => assert.fail('a checked address must use the pinned Node transport, not fetch');

    const sent = await fireDispatch([{
      ...preview,
      url: `http://rebinding.example.test:${port}/hook`,
    }], { fetchImpl, guard });
    assert.equal(sent[0].ok, true, JSON.stringify(sent));
    assert.equal(sent[0].status, 200, JSON.stringify(sent));
    assert.equal(receivedHost, `rebinding.example.test:${port}`, 'the socket is pinned while the HTTP host stays intact');

    const redirected = await fireDispatch([{
      ...preview,
      url: `http://rebinding.example.test:${port}/redirect`,
    }], { fetchImpl, guard });
    assert.equal(redirected[0].ok, false);
    assert.equal(redirected[0].status, 302);
    assert.equal(privateRedirectHits, 0, 'an approved target cannot redirect the service to a second unchecked URL');

    // An allowlisted/internal receiver has no policy-approved public address to
    // pin, but its initial URL is still the only URL the operator approved.
    const allowlistedRedirect = await fireDispatch([{
      ...preview,
      url: `http://127.0.0.1:${port}/redirect`,
    }], { guard: async () => ({ allowed: true }) });
    assert.equal(allowlistedRedirect[0].status, 302);
    assert.equal(privateRedirectHits, 0, 'the non-pinned guarded fetch path also refuses redirects');
  } finally {
    await new Promise((resolve) => receiver.close(resolve));
  }
});

/* --- T-044: dispatch idempotency --- */

function reminder(grantId, closesOn) {
  return { grantId, closesOn, grantName: { sv: grantId, en: grantId }, provider: 'p', phase: 1, url: 'https://x.test' };
}

function previewOf(hookId, reminders) {
  return {
    hookId,
    url: `http://example.test/${hookId}`,
    thresholdDays: 30,
    reminders,
    dedupKeys: reminders.map((r) => reminderKey(hookId, r)),
  };
}

test('T-044: the dedup key is stable per hook, grant and closing date', () => {
  const a = reminderKey('h1', reminder('g1', '2026-10-01'));
  const b = reminderKey('h1', reminder('g1', '2026-10-01'));
  const otherDate = reminderKey('h1', reminder('g1', '2026-11-01'));
  const otherHook = reminderKey('h2', reminder('g1', '2026-10-01'));
  assert.equal(a, b, 'the same deadline produces the same key');
  assert.notEqual(a, otherDate, 'a new closing date is a new announcement');
  assert.notEqual(a, otherHook, 'every hook gets its own delivery');
});

test('T-044: a repeated dispatch skips what was already delivered', async () => {
  const reminders = [reminder('g1', '2026-10-01'), reminder('g2', '2026-10-05')];
  const bodies = [];
  const fetchImpl = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return { ok: true, status: 200 };
  };

  const first = await fireDispatch([previewOf('h1', reminders)], { fetchImpl });
  assert.equal(first[0].ok, true);
  assert.deepEqual(first[0].delivered, [reminderKey('h1', reminders[0]), reminderKey('h1', reminders[1])]);
  assert.deepEqual(first[0].skipped, []);
  assert.equal(bodies[0].reminders.length, 2);

  const delivered = new Set(first[0].delivered);
  const second = await fireDispatch([previewOf('h1', reminders)], { fetchImpl, delivered });
  assert.equal(bodies.length, 1, 'nothing is posted a second time');
  assert.equal(second[0].status, 204);
  assert.deepEqual(second[0].skipped, first[0].delivered, 'both reminders are reported as skipped');
  assert.deepEqual(second[0].delivered, []);
});

test('T-044: a hook with only new deadlines still gets its payload', async () => {
  const old1 = reminder('g1', '2026-10-01');
  const fresh = reminder('g2', '2026-11-01');
  const bodies = [];
  const fetchImpl = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return { ok: true, status: 200 };
  };
  const delivered = new Set([reminderKey('h1', old1)]);

  const out = await fireDispatch([previewOf('h1', [old1, fresh])], { fetchImpl, delivered });
  assert.equal(bodies.length, 1, 'the payload is sent because one reminder is new');
  assert.deepEqual(
    bodies[0].reminders.map((r) => r.grantId),
    ['g2'],
    'only the undelivered reminder goes out',
  );
  assert.deepEqual(out[0].skipped, [reminderKey('h1', old1)]);
  assert.deepEqual(out[0].delivered, [reminderKey('h1', fresh)]);
});

test('T-044: a failed send is not recorded, so the next run retries it', async () => {
  const reminders = [reminder('g1', '2026-10-01')];
  const failing = async () => ({ ok: false, status: 500 });
  const out = await fireDispatch([previewOf('h1', reminders)], { fetchImpl: failing });
  assert.equal(out[0].ok, false);
  assert.deepEqual(out[0].delivered, [], 'a failure must not mark the reminder delivered');
  assert.deepEqual(out[0].skipped, []);
});

test('T-044: force re-sends an already delivered reminder', async () => {
  const reminders = [reminder('g1', '2026-10-01')];
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: true, status: 200 };
  };
  const delivered = new Set([reminderKey('h1', reminders[0])]);
  const out = await fireDispatch([previewOf('h1', reminders)], { fetchImpl, delivered, force: true });
  assert.equal(calls, 1, 'an explicit operator re-send goes out');
  assert.deepEqual(out[0].delivered, [reminderKey('h1', reminders[0])]);
  assert.deepEqual(out[0].skipped, []);
});

test('T-044: the preview reports which reminders a real send would skip', () => {
  const grants = loadGrants();
  const hooks = [{ id: 'h1', url: 'http://example.test/h1', thresholdDays: 400, createdAt: '2026-09-01T00:00:00.000Z' }];
  const now = new Date('2026-09-11T12:00:00.000Z');
  const previews = previewDispatch(grants, hooks, 'sv', now);
  assert.ok(previews[0].reminders.length > 0, 'the catalog has dated deadlines');
  assert.equal(previews[0].dedupKeys.length, previews[0].reminders.length);
  assert.deepEqual(previews[0].alreadyDelivered, [], 'nothing delivered yet');

  const firstKey = previews[0].dedupKeys[0];
  const withHistory = previewDispatch(grants, hooks, 'sv', now, new Set([firstKey]));
  assert.deepEqual(withHistory[0].alreadyDelivered, [firstKey]);
  assert.equal(
    withHistory[0].alreadyDelivered.length,
    1,
    'only the delivered reminder is excluded, not the whole payload',
  );
});

// A transport failure is the transient case retries exist for. Before this,
// the retry loop sat inside one try/catch: the first thrown error ended the
// dispatch after a single attempt while an HTTP 503 got three, so a webhook
// target that blipped lost its reminder until the next run.
test('fireDispatch retries a transport error and then succeeds', async () => {
  let n = 0;
  const fetchImpl = async () => {
    n += 1;
    if (n < 3) throw new Error('ECONNRESET');
    return { ok: true, status: 200 };
  };
  const out = await fireDispatch([preview], fetchImpl);
  assert.equal(n, 3, 'the bounded attempt budget is used for transport errors too');
  assert.equal(out[0].ok, true);
  assert.deepEqual(out[0].delivered, preview.dedupKeys);
});

test('fireDispatch reports the last transport error when every attempt fails', async () => {
  let n = 0;
  const fetchImpl = async () => {
    n += 1;
    throw new Error(`socket hang up ${n}`);
  };
  const out = await fireDispatch([preview], fetchImpl);
  assert.equal(n, 3, 'attempts stay bounded — a dead target is not retried forever');
  assert.equal(out[0].ok, false);
  assert.equal(out[0].error, 'socket hang up 3');
  assert.deepEqual(out[0].delivered, [], 'a failed send is never recorded as delivered');
});
