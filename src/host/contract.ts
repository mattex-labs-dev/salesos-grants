/**
 * Host adapter contract v1 (T-051).
 *
 * This is the typed, versioned description of what a SalesOS host (or any other
 * product) may rely on when it embeds `@salesos/grants`. It exists because
 * HD-014 (DECIDED 2026-09-16, option B) opens the host/CRM lane and the design
 * document `docs/design/salesos-host-contract.v1.md` §9 asks for a *narrow
 * adapter contract with tests* rather than a broad integration.
 *
 * Design rules:
 *
 * - **Explicit and typed.** The descriptor is a plain frozen object; hosts can
 *   assert it at startup instead of inferring behaviour from prose.
 * - **Versionable and additive.** `major` breaks, `minor` adds. A host built for
 *   `1.0.0` keeps working against `1.2.0`; the reverse is not claimed, because
 *   the host would expect operations the module does not expose yet.
 * - **Deterministic digest.** `contractDigest()` is a SHA-256 over a canonical
 *   serialisation of the descriptor. It contains no timestamps, counts or paths,
 *   so it changes only when the contract itself changes — a host can pin it.
 * - **Independently testable.** No I/O, no environment, no grants: the descriptor
 *   is a pure function of the code, which is why `test/contract.test.mjs` can
 *   assert it without a server or a catalog.
 */

import { createHash } from 'crypto';

/** Stable identifier for this contract family. */
export const HOST_CONTRACT_ID = 'salesos-grants.host-adapter';

/** Contract version. Bump `minor` for additive changes, `major` for breaking. */
export const HOST_CONTRACT_VERSION = '1.0.0';

/** Operations the stateless host port offers. */
export const HOST_ADAPTER_OPERATION_IDS = [
  'match',
  'draft',
  'reminders',
  'completeness',
  'aid',
  'strategy',
] as const;

export type HostOperationId = (typeof HOST_ADAPTER_OPERATION_IDS)[number];

export interface HostContractOperation {
  id: HostOperationId;
  /** What the operation answers, in the host's words. */
  summary: string;
  /** Request shape, as documented for the host mapper. */
  input: string;
  /** Result shape the host may persist as a derived snapshot. */
  output: string;
  /** `true` when a caller-supplied `now` makes the result byte-stable. */
  deterministicWithNow: boolean;
  /** `true` when the operation reads no local runtime state (no CRM drift). */
  stateless: boolean;
  notes: string;
}

/** The six operations of v1. Adding one is a `minor` bump; changing one is `major`. */
export const HOST_CONTRACT_OPERATIONS: readonly HostContractOperation[] = Object.freeze([
  {
    id: 'match',
    summary: 'Rank the catalog for one company profile.',
    input: 'CompanyProfile (inline) + lang + optional now/weights',
    output: 'MatchResult (matches[], followUpQuestions[])',
    deterministicWithNow: true,
    stateless: true,
    notes: 'Unknown facts stay unknown: a missing value never becomes a pass.',
  },
  {
    id: 'draft',
    summary: 'Generate the application draft (markdown) for one company × grant.',
    input: 'CompanyProfile (inline) + grantId + lang',
    output: '{ grantId, lang, markdown }',
    deterministicWithNow: false,
    stateless: true,
    notes: 'Unknown grant id fails with code GRANT_NOT_FOUND (status 404).',
  },
  {
    id: 'reminders',
    summary: 'Deadlines inside a window, soonest first, with exact closesOn dates.',
    input: 'lang + maxDays (1–3650, default 45) + optional includeClosed/now',
    output: 'DeadlineReminder[]',
    deterministicWithNow: true,
    stateless: true,
    notes: 'Read-only view; nothing is sent and no dispatch state is written.',
  },
  {
    id: 'completeness',
    summary: 'Profile completeness score plus the gaps that weaken eligibility.',
    input: 'CompanyProfile (inline)',
    output: 'CompletenessReport ({ score, filled, total, missing[] })',
    deterministicWithNow: false,
    stateless: true,
    notes: 'The host turns missing gaps into CRM field requests.',
  },
  {
    id: 'aid',
    summary: 'De minimis headroom for one company, using host-supplied pipeline rows.',
    input: 'CompanyProfile (inline) + optional ApplicationRecord[]',
    output: 'AidHeadroom',
    deterministicWithNow: false,
    stateless: true,
    notes: 'The host owns the pipeline rows; the module never reads its local store here.',
  },
  {
    id: 'strategy',
    summary: 'Phase 1–3 plan and advisor-facing report markdown.',
    input: 'CompanyProfile (inline) + lang + optional ApplicationRecord[]/now',
    output: 'StrategyPlan (phases[], aid, reportMarkdown)',
    deterministicWithNow: true,
    stateless: true,
    notes: 'Composed from match + completeness + host-supplied pipeline rows.',
  },
]);

/** One machine-readable contract description. Frozen; safe to hand to a host. */
export interface HostContractDescriptor {
  contractId: string;
  contractVersion: string;
  service: 'salesos-grants';
  runtimeMode: 'runtime-agnostic';
  operations: readonly HostContractOperation[];
  dataBoundary: {
    /** Sent by the host into the module. */
    inbound: readonly string[];
    /** Returned by the module; the host may store derived snapshots only. */
    outbound: readonly string[];
    /** Never crosses this boundary by default. */
    neverCrosses: readonly string[];
  };
  guarantees: readonly string[];
  /** Patterns the contract rejects unless the Human explicitly approves them. */
  rejectedPatterns: readonly string[];
  errorContract: {
    /** Every error the port throws carries `code` and `status`. */
    shape: readonly string[];
    codes: Readonly<Record<string, number>>;
  };
}

const DATA_BOUNDARY: HostContractDescriptor['dataBoundary'] = Object.freeze({
  inbound: Object.freeze([
    'CompanyProfile (id, name, country + optional facts; unknowns preserved)',
    'lang (sv|en)',
    'now (ISO-8601, optional — pins time-dependent results)',
    'ApplicationRecord[] (optional, host-owned pipeline rows)',
    'ScoreWeights (optional, host-owned calibration)',
  ]),
  outbound: Object.freeze([
    'MatchResult.matches[] (status, score, ruleOutcomes, urgency, recommendation)',
    'MatchResult.followUpQuestions[]',
    'Draft markdown per company × grant',
    'DeadlineReminder[] with exact closesOn dates',
    'CompletenessReport',
    'AidHeadroom',
    'StrategyPlan (phases + reportMarkdown)',
  ]),
  neverCrosses: Object.freeze([
    'API keys, tokens, CRM credentials or any secret',
    'Raw private e-mail threads or background documents',
    'Customer PII beyond the matching/application fields above',
    'Gitignored private profiles under data/companies/private/',
    'Another product database or CRM internals',
  ]),
});

const GUARANTEES: readonly string[] = Object.freeze([
  'Unknown facts are never inferred, coerced or silently treated as a pass.',
  'Every operation is stateless: no local runtime or CRM state is read.',
  'Results are deterministic for a fixed catalog, profile, lang and now.',
  'Grant facts (amounts, deadlines, eligibility rules) come from data/grants only.',
  'Errors carry a stable code and an HTTP-compatible status; messages name the fix.',
  'Calling the module never mutates host data.',
]);

const REJECTED_PATTERNS: readonly string[] = Object.freeze([
  'Inferring grant facts or FX conversion inside the adapter.',
  'Writing host/CRM objects from the adapter (the host owns persistence).',
  'Making the adapter a silent second system of record.',
  'Calling a runtime (OpenClaw or other) directly from adapter code.',
  'Serving the sidecar to a browser without the SalesOS backend/proxy in front.',
]);

const ERROR_CODES: Readonly<Record<string, number>> = Object.freeze({
  INVALID_REQUEST: 400,
  CAPABILITY_DISABLED: 403,
  GRANT_NOT_FOUND: 404,
  CONTRACT_VERSION_INCOMPATIBLE: 409,
});

/**
 * Build the descriptor. Pure: no timestamps, no counts, no paths, no env — the
 * digest must stay stable across runs and deployments.
 */
export function buildHostContractDescriptor(): HostContractDescriptor {
  return deepFreeze({
    contractId: HOST_CONTRACT_ID,
    contractVersion: HOST_CONTRACT_VERSION,
    service: 'salesos-grants' as const,
    runtimeMode: 'runtime-agnostic' as const,
    operations: HOST_CONTRACT_OPERATIONS,
    dataBoundary: DATA_BOUNDARY,
    guarantees: GUARANTEES,
    rejectedPatterns: REJECTED_PATTERNS,
    errorContract: {
      shape: Object.freeze(['code: string', 'status: number', 'message: string']),
      codes: ERROR_CODES,
    },
  });
}

/** The descriptor for the running build (a frozen singleton). */
export const HOST_CONTRACT: HostContractDescriptor = buildHostContractDescriptor();

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

/**
 * Canonical JSON: object keys sorted, so two structurally identical descriptors
 * serialise identically regardless of literal order. Used only for the digest.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) out[key] = sortValue(source[key]);
    return out;
  }
  return value;
}

/** SHA-256 (hex) over the canonical descriptor — the value a host may pin. */
export function contractDigest(descriptor: HostContractDescriptor = HOST_CONTRACT): string {
  return createHash('sha256').update(canonicalJson(descriptor), 'utf8').digest('hex');
}

/** Result of comparing a host's expected version with the service version. */
export interface ContractCompatibility {
  compatible: boolean;
  hostVersion: string;
  serviceVersion: string;
  reason: string;
}

/** Thrown when a host pins a version this build cannot honour. */
export class HostContractVersionError extends Error {
  readonly code = 'CONTRACT_VERSION_INCOMPATIBLE';
  readonly status = 409;
  readonly hostVersion: string;
  readonly serviceVersion: string;

  constructor(hostVersion: string, serviceVersion: string, reason: string) {
    super(
      `host expects contract ${hostVersion} but this build provides ${serviceVersion}: ${reason} ` +
        '(see docs/design/salesos-host-adapter.v1.md §compatibility)',
    );
    this.name = 'HostContractVersionError';
    this.hostVersion = hostVersion;
    this.serviceVersion = serviceVersion;
  }
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * Compare a host's pinned contract version with the running build.
 *
 * Same major + host minor ≤ service minor is compatible, because minors are
 * additive: the service exposes everything the host knows plus possibly more.
 * A host built for a *newer* minor than the build provides is rejected — it
 * would call operations that do not exist here.
 */
export function checkContractVersion(
  hostVersion: string,
  serviceVersion: string = HOST_CONTRACT_VERSION,
): ContractCompatibility {
  const result = (compatible: boolean, reason: string): ContractCompatibility => ({
    compatible,
    hostVersion,
    serviceVersion,
    reason,
  });
  const host = SEMVER.exec(hostVersion.trim());
  const service = SEMVER.exec(serviceVersion.trim());
  if (!host) return result(false, `'${hostVersion}' is not a major.minor.patch version`);
  if (!service) return result(false, `'${serviceVersion}' is not a major.minor.patch version`);
  if (host[1] !== service[1]) {
    return result(false, `major ${host[1]} does not match the service major ${service[1]}`);
  }
  if (Number(host[2]) > Number(service[2])) {
    return result(false, `host minor ${host[2]} is newer than the service minor ${service[2]}`);
  }
  return result(true, `major ${host[1]} matches and minor ${host[2]} ≤ ${service[2]}`);
}

/** Throw a `HostContractVersionError` unless the host version is compatible. */
export function assertContractCompatible(
  hostVersion: string,
  serviceVersion: string = HOST_CONTRACT_VERSION,
): ContractCompatibility {
  const compatibility = checkContractVersion(hostVersion, serviceVersion);
  if (!compatibility.compatible) {
    throw new HostContractVersionError(hostVersion, serviceVersion, compatibility.reason);
  }
  return compatibility;
}
