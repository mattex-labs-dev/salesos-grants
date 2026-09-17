/**
 * Stateless host adapter (T-051) — option A of `docs/design/salesos-host-contract.v1.md`.
 *
 * A SalesOS host (or any other product) imports this port instead of reaching
 * into the engine, the catalog loader or the local runtime store. The port takes
 * a `CompanyProfile` inline and returns derived results; the host stays the
 * system of record. That is the whole point of the boundary:
 *
 *   PropertyX / SalesOS / LegalOS → host adapter port → engine → catalog data
 *
 * What the adapter deliberately does **not** do:
 *
 * - it never reads `data/runtime/state.json` (no second CRM, no drift);
 * - it never writes anything (no companies, applications, webhooks, dispatch);
 * - it never talks to a runtime, a model provider or another product's database;
 * - it never invents grant facts — the catalog is the only source.
 *
 * It is reserved behind `SALESOS_GRANTS_HOST_ADAPTER_ENABLED` (default OFF, see
 * `src/capabilities.ts`), so embedding it is an explicit deployment decision and
 * a stray import cannot start serving customer data in production.
 */

import {
  AidHeadroom,
  ApplicationRecord,
  CompanyProfile,
  CompletenessReport,
  DeadlineReminder,
  Grant,
  Lang,
  MatchResult,
  ScoreWeights,
  StrategyPlan,
} from '../types';
import { loadGrants, getGrant } from '../catalog';
import { matchGrants } from '../engine/match';
import { generateDraft } from '../application/draft';
import { profileCompleteness } from '../engine/completeness';
import { listDeadlines } from '../engine/reminders';
import { aidHeadroom } from '../engine/aid';
import { buildStrategy } from '../engine/strategy';
import { requireProfileIdentity } from '../profile';
import {
  assertCapability,
  Capabilities,
  resolveCapabilities,
} from '../capabilities';
import {
  HOST_ADAPTER_OPERATION_IDS,
  HOST_CONTRACT_ID,
  HOST_CONTRACT_VERSION,
  HostOperationId,
  contractDigest,
} from './contract';

/** Request for `match()`. */
export interface HostMatchRequest {
  company: CompanyProfile;
  lang?: Lang;
  now?: Date;
  /** Optional host-owned calibration; omitting it uses the plain rule engine. */
  weights?: ScoreWeights;
}

/** Request for `draft()`. */
export interface HostDraftRequest {
  company: CompanyProfile;
  grantId: string;
  lang?: Lang;
}

/** Request for `reminders()`. */
export interface HostReminderRequest {
  lang?: Lang;
  /** Days ahead to look. Integer 1–3650, default 45 (same contract as the API). */
  maxDays?: number;
  includeClosed?: boolean;
  now?: Date;
}

/** Request for `aid()` / `strategy()`; the host supplies its own pipeline rows. */
export interface HostPipelineRequest {
  company: CompanyProfile;
  lang?: Lang;
  now?: Date;
  /** Host-owned application rows. Never read from the local runtime store here. */
  applications?: ApplicationRecord[];
}

/** What `describe()` reports. Volatile fields are excluded from the digest. */
export interface HostAdapterDescription {
  contractId: string;
  contractVersion: string;
  /** SHA-256 of the contract descriptor; a host may pin it at startup. */
  digest: string;
  capabilities: Capabilities;
  /** Where the served catalog comes from. */
  catalogSource: 'bundled' | 'host';
  /** Catalog size once loaded; `null` until the first catalog-backed call. */
  grants: number | null;
  operations: readonly HostOperationId[];
}

/** The port a host programs against. All methods are synchronous and pure. */
export interface SalesOSGrantEnginePort {
  readonly contractId: string;
  readonly contractVersion: string;
  describe(): HostAdapterDescription;
  match(request: HostMatchRequest): MatchResult;
  draft(request: HostDraftRequest): { grantId: string; lang: Lang; markdown: string };
  reminders(request?: HostReminderRequest): DeadlineReminder[];
  completeness(company: CompanyProfile): CompletenessReport;
  aid(request: HostPipelineRequest): AidHeadroom;
  strategy(request: HostPipelineRequest): StrategyPlan;
}

export interface HostAdapterOptions {
  /** Catalog to serve. Defaults to the bundled `data/grants/*.json` catalog. */
  grants?: Grant[];
  /**
   * The embedding host's explicit capability decision. Defaults to the process
   * environment; this is the same record the environment resolves to, not a
   * second mechanism (used by tests and by hosts that load config themselves).
   */
  capabilities?: Partial<Capabilities>;
  /** Environment to resolve capabilities from when `capabilities` is absent. */
  env?: Record<string, string | undefined>;
  /** Clock. Requests may pass `now`; this is only the fallback. */
  clock?: () => Date;
}

function hostError(code: string, status: number, message: string): Error {
  return Object.assign(new Error(message), { code, status });
}

/** Same `days` contract as `/v1/reminders` (T-039): fail loudly, never silently. */
function checkMaxDays(maxDays: number | undefined): number {
  if (maxDays === undefined) return 45;
  if (!Number.isInteger(maxDays) || maxDays < 1 || maxDays > 3650) {
    throw hostError(
      'INVALID_REQUEST',
      400,
      `maxDays must be an integer between 1 and 3650 (got '${String(maxDays)}')`,
    );
  }
  return maxDays;
}

/**
 * Create the host port.
 *
 * Throws `CapabilityDisabledError` (code `CAPABILITY_DISABLED`, status 403)
 * unless the `hostAdapter` capability is enabled — flags default to OFF.
 */
export function createHostAdapter(options: HostAdapterOptions = {}): SalesOSGrantEnginePort {
  const capabilities: Capabilities = {
    ...resolveCapabilities(options.env ?? process.env),
    ...(options.capabilities ?? {}),
  };
  assertCapability('hostAdapter', capabilities);

  const clock = options.clock ?? (() => new Date());
  const hostCatalog = options.grants;
  let catalog: Grant[] | undefined = hostCatalog;

  /** Load the catalog on first use so `describe()` never touches the filesystem. */
  function grants(): Grant[] {
    if (!catalog) catalog = loadGrants();
    return catalog;
  }

  function requireGrant(grantId: string): Grant {
    if (typeof grantId !== 'string' || grantId === '') {
      throw hostError('INVALID_REQUEST', 400, 'grantId must be a non-empty string');
    }
    const grant = getGrant(grants(), grantId);
    if (!grant) throw hostError('GRANT_NOT_FOUND', 404, `grant not found: ${grantId}`);
    return grant;
  }

  return {
    contractId: HOST_CONTRACT_ID,
    contractVersion: HOST_CONTRACT_VERSION,

    describe(): HostAdapterDescription {
      return {
        contractId: HOST_CONTRACT_ID,
        contractVersion: HOST_CONTRACT_VERSION,
        digest: contractDigest(),
        capabilities: { ...capabilities },
        catalogSource: hostCatalog ? 'host' : 'bundled',
        grants: catalog ? catalog.length : null,
        operations: HOST_ADAPTER_OPERATION_IDS,
      };
    },

    match(request: HostMatchRequest): MatchResult {
      const company = requireProfileIdentity(request?.company);
      const lang: Lang = request.lang ?? 'sv';
      const now = request.now ?? clock();
      // No `learnWeights(listApplications())` here on purpose: the port is
      // stateless, so a host that wants outcome calibration passes its own rows.
      return matchGrants(company, grants(), lang, now, request.weights);
    },

    draft(request: HostDraftRequest): { grantId: string; lang: Lang; markdown: string } {
      const company = requireProfileIdentity(request?.company);
      const grant = requireGrant(request?.grantId);
      const lang: Lang = request.lang ?? 'sv';
      return { grantId: grant.id, lang, markdown: generateDraft(company, grant, lang) };
    },

    reminders(request: HostReminderRequest = {}): DeadlineReminder[] {
      const lang: Lang = request.lang ?? 'sv';
      const maxDays = checkMaxDays(request.maxDays);
      return listDeadlines(grants(), lang, {
        maxDays,
        includeClosed: request.includeClosed === true,
        now: request.now ?? clock(),
      });
    },

    completeness(company: CompanyProfile): CompletenessReport {
      return profileCompleteness(requireProfileIdentity(company));
    },

    aid(request: HostPipelineRequest): AidHeadroom {
      const company = requireProfileIdentity(request?.company);
      const applications = Array.isArray(request?.applications) ? request.applications : [];
      return aidHeadroom(company, applications);
    },

    strategy(request: HostPipelineRequest): StrategyPlan {
      const company = requireProfileIdentity(request?.company);
      const lang: Lang = request.lang ?? 'sv';
      const now = request.now ?? clock();
      const applications = Array.isArray(request?.applications) ? request.applications : [];
      const match = matchGrants(company, grants(), lang, now);
      const completeness = profileCompleteness(company);
      const aid = aidHeadroom(company, applications);
      return buildStrategy(match, completeness, aid, lang, now);
    },
  };
}
