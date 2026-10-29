import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePush } from '../scripts/ops/push-guard.mjs';

const sha = (c) => c.repeat(40);

// T-PG-1: a feature branch push is the normal case and must not be obstructed.
test('T-PG-1 push to a feature branch is allowed', () => {
  const result = evaluatePush([
    { localRef: 'refs/heads/arena/x', localSha: sha('a'), remoteRef: 'refs/heads/arena/x', remoteSha: sha('b') },
  ]);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.reasons, []);
});

// T-PG-2: the incident class BL-011 / BL-003 describe — a direct push to main.
test('T-PG-2 direct push to main is refused and explains the merge path', () => {
  const result = evaluatePush([
    { localRef: 'refs/heads/main', localSha: sha('a'), remoteRef: 'refs/heads/main', remoteSha: sha('b') },
  ]);
  assert.equal(result.allowed, false);
  assert.match(result.reasons[0], /main is merge-only/);
});

test('T-PG-3 pushing a feature branch ref onto main is refused (renamed-ref bypass)', () => {
  const result = evaluatePush([
    { localRef: 'refs/heads/arena/x', localSha: sha('a'), remoteRef: 'refs/heads/main', remoteSha: sha('b') },
  ]);
  assert.equal(result.allowed, false);
  assert.match(result.reasons[0], /refs\/heads\/arena\/x -> refs\/heads\/main/);
});

test('T-PG-4 deleting main is refused even though there is no new commit', () => {
  const result = evaluatePush([
    { localRef: '(delete)', localSha: '0'.repeat(40), remoteRef: 'refs/heads/main', remoteSha: sha('b') },
  ]);
  assert.equal(result.allowed, false);
  assert.match(result.reasons[0], /refusing to delete/);
});

test('T-PG-5 an all-zero sha with a ref-shaped local name still counts as a delete', () => {
  const result = evaluatePush([
    { localRef: 'refs/heads/main', localSha: '0'.repeat(40), remoteRef: 'refs/heads/main', remoteSha: sha('b') },
  ]);
  assert.equal(result.allowed, false);
  assert.match(result.reasons[0], /refusing to delete/);
});

test('T-PG-6 tags are not disturbed by the main-only rule', () => {
  const result = evaluatePush([
    { localRef: 'refs/tags/v1.0.0', localSha: sha('a'), remoteRef: 'refs/tags/v1.0.0', remoteSha: '' },
    { localRef: 'refs/tags/archive/x-20261029', localSha: sha('c'), remoteRef: 'refs/tags/archive/x-20261029', remoteSha: '' },
  ]);
  assert.equal(result.allowed, true);
});

// T-PG-7: a multi-ref push is refused as a whole if any single ref is protected.
// Partial application would leave the caller believing the push succeeded.
test('T-PG-7 one protected ref poisons the whole push', () => {
  const result = evaluatePush([
    { localRef: 'refs/heads/arena/x', localSha: sha('a'), remoteRef: 'refs/heads/arena/x', remoteSha: sha('b') },
    { localRef: 'refs/heads/main', localSha: sha('a'), remoteRef: 'refs/heads/main', remoteSha: sha('b') },
  ]);
  assert.equal(result.allowed, false);
  assert.equal(result.reasons.length, 1);
});

test('T-PG-8 an empty ref list is allowed (nothing to protect)', () => {
  assert.equal(evaluatePush([]).allowed, true);
});
