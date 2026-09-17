/**
 * T-051: the host adapter contract must be something a host can pin.
 *
 * These tests assert the properties that make pinning safe: the descriptor is
 * deterministic, frozen, free of volatile content, fully described, and the
 * digest actually covers the content (a changed contract changes the digest).
 * They need no server, no catalog and no environment — the contract is a pure
 * function of the code, which is exactly what "independently testable" means.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOST_ADAPTER_OPERATION_IDS,
  HOST_CONTRACT,
  HOST_CONTRACT_ID,
  HOST_CONTRACT_OPERATIONS,
  HOST_CONTRACT_VERSION,
  HostContractVersionError,
  assertContractCompatible,
  buildHostContractDescriptor,
  canonicalJson,
  checkContractVersion,
  contractDigest,
} from '../lib/host/contract.js';

/** Capture what a call throws (`assert.throws` itself returns nothing). */
function errored(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected the call to throw');
}

test('T-051: the descriptor is deterministic and the digest reproducible', () => {
  const first = buildHostContractDescriptor();
  const second = buildHostContractDescriptor();
  assert.equal(canonicalJson(first), canonicalJson(second));
  assert.equal(contractDigest(first), contractDigest(second));
  assert.match(contractDigest(), /^[0-9a-f]{64}$/);
  assert.equal(HOST_CONTRACT.contractId, HOST_CONTRACT_ID);
  assert.equal(HOST_CONTRACT.contractVersion, HOST_CONTRACT_VERSION);
  // Runtime-agnostic by contract: OpenClaw (or any other runtime) is an
  // implementation detail of the host, never part of this boundary.
  assert.equal(HOST_CONTRACT.runtimeMode, 'runtime-agnostic');
});

test('T-051: the descriptor is frozen and carries no volatile content', () => {
  const descriptor = buildHostContractDescriptor();
  assert.throws(() => { descriptor.contractVersion = '9.9.9'; }, TypeError);
  assert.throws(() => { descriptor.operations.push({}); }, TypeError);
  assert.throws(() => { descriptor.dataBoundary.inbound.push('x'); }, TypeError);

  const serialized = canonicalJson(descriptor);
  assert.equal(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(serialized), false, 'no timestamps in a digest input');
  for (const volatile of ['generatedAt', 'timestamp', 'now', 'cwd', 'path', 'count', 'rows']) {
    assert.equal(serialized.includes(`"${volatile}"`), false, `${volatile} must not be part of the contract`);
  }
  // Keys are part of the contract surface: an accidental addition would change
  // every host's pinned digest, so it has to be a deliberate edit here too.
  assert.deepEqual(Object.keys(descriptor).sort(), [
    'contractId', 'contractVersion', 'dataBoundary', 'errorContract',
    'guarantees', 'operations', 'rejectedPatterns', 'runtimeMode', 'service',
  ]);
});

test('T-051: the digest covers the content it claims to cover', () => {
  const baseline = contractDigest();
  const copy = JSON.parse(canonicalJson(buildHostContractDescriptor()));
  copy.guarantees.push('A guarantee that is not in the code.');
  assert.notEqual(contractDigest(copy), baseline);

  const other = JSON.parse(canonicalJson(buildHostContractDescriptor()));
  other.operations[0].output = 'Something else';
  assert.notEqual(contractDigest(other), baseline);
});

test('T-051: every operation is described and the id set is closed', () => {
  const ids = HOST_CONTRACT_OPERATIONS.map((o) => o.id);
  assert.deepEqual(ids, [...HOST_ADAPTER_OPERATION_IDS]);
  assert.equal(new Set(ids).size, ids.length, 'operation ids must be unique');
  for (const op of HOST_CONTRACT_OPERATIONS) {
    assert.ok(op.summary.length > 10, `${op.id}: summary`);
    assert.ok(op.input.length > 0, `${op.id}: input`);
    assert.ok(op.output.length > 0, `${op.id}: output`);
    assert.ok(op.notes.length > 10, `${op.id}: notes`);
    assert.equal(typeof op.deterministicWithNow, 'boolean');
    // Statelessness is the property that keeps the sidecar from becoming a
    // second CRM: no operation may read the local runtime store.
    assert.equal(op.stateless, true, `${op.id} must be stateless`);
  }
});

test('T-051: the data boundary states what may and may not cross it', () => {
  const { dataBoundary, guarantees, rejectedPatterns, errorContract } = HOST_CONTRACT;
  assert.ok(dataBoundary.inbound.length >= 4);
  assert.ok(dataBoundary.outbound.length >= 6);
  assert.ok(dataBoundary.neverCrosses.length >= 4);
  assert.ok(dataBoundary.neverCrosses.some((line) => /secret|credential/i.test(line)));
  assert.ok(dataBoundary.neverCrosses.some((line) => /database/i.test(line)));
  assert.ok(guarantees.length >= 5);
  assert.ok(rejectedPatterns.length >= 4);
  assert.equal(errorContract.codes.INVALID_REQUEST, 400);
  assert.equal(errorContract.codes.CAPABILITY_DISABLED, 403);
  assert.equal(errorContract.codes.GRANT_NOT_FOUND, 404);
  assert.deepEqual(errorContract.shape, ['code: string', 'status: number', 'message: string']);
});

test('T-051: version compatibility is same-major and host-minor ≤ service-minor', () => {
  assert.equal(checkContractVersion('1.0.0').compatible, true);
  assert.equal(checkContractVersion('1.0.0', '1.2.0').compatible, true, 'additive service minor');
  assert.equal(checkContractVersion(' 1.0.0 ').compatible, true, 'whitespace tolerated');
  assert.equal(checkContractVersion('1.1.0', '1.0.0').compatible, false, 'host expects newer operations');
  assert.equal(checkContractVersion('2.0.0').compatible, false, 'major break');
  assert.equal(checkContractVersion('1.0').compatible, false);
  assert.equal(checkContractVersion('v1.0.0').compatible, false);
  assert.equal(checkContractVersion('latest').compatible, false);
  assert.match(checkContractVersion('2.0.0').reason, /major/);
});

test('T-051: an incompatible pinned version fails loudly with a typed error', () => {
  const ok = assertContractCompatible('1.0.0');
  assert.equal(ok.compatible, true);

  const err = errored(() => assertContractCompatible('2.1.0'));
  assert.ok(err instanceof HostContractVersionError);
  assert.equal(err.code, 'CONTRACT_VERSION_INCOMPATIBLE');
  assert.equal(err.status, 409);
  assert.equal(err.hostVersion, '2.1.0');
  assert.equal(err.serviceVersion, HOST_CONTRACT_VERSION);
  assert.match(err.message, /2\.1\.0/);
  assert.match(err.message, /salesos-host-adapter\.v1\.md/);
});
