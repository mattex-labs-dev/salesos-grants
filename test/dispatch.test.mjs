/** T-015 remaining local scope: retry 429/5xx, no retry on 4xx other than 429. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fireDispatch } from '../lib/engine/dispatch.js';

const preview = {
  hookId: 'h1',
  url: 'http://example.test/hook',
  thresholdDays: 14,
  reminders: [{ grantId: 'interreg-oks' }],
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
