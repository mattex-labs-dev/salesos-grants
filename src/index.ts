/**
 * @salesos/grants – public API
 *
 * Embed as a library in SalesOS, run as a standalone HTTP service,
 * or use the CLI. All content is available in Swedish and English.
 */
export * from './types';
export * from './i18n';
export { loadDataDir, listGrantFiles, loadGrants, getGrant, validateGrant } from './catalog';
export { matchGrant, matchGrants } from './engine/match';
export { computeUrgency } from './engine/deadlines';
export { generateDraft } from './application/draft';
export { profileCompleteness } from './engine/completeness';
export { listDeadlines, closingSoonCount } from './engine/reminders';
export { catalogFreshness, ageInDays, DEFAULT_STALE_AFTER_DAYS } from './engine/freshness';
export { generateBriefing } from './engine/briefing';
export { aidHeadroom, SE_DE_MINIMIS_SEK, EU_DE_MINIMIS_EUR } from './engine/aid';
export { learnWeights, learnWeightsForCompany } from './engine/outcomes';
export { buildStrategy, generateStrategyReport } from './engine/strategy';
export { toIcs } from './engine/ics';
export { defaultChecklist } from './engine/checklist';
export { previewDispatch, fireDispatch, reminderKey, DispatchOptions, DispatchSendResult } from './engine/dispatch';
// T-032b — outbound webhook target policy (IP/metadata blocking, default OFF).
export {
  WEBHOOK_IP_POLICY_ENV_VAR,
  WEBHOOK_IP_POLICIES,
  WebhookIpPolicy,
  parseWebhookIpPolicy,
  resolveWebhookIpPolicy,
  describeWebhookIpPolicy,
} from './capabilities';
export {
  WEBHOOK_RESOLVE_TIMEOUT_MS,
  AddressCategory,
  AddressVerdict,
  TargetCheck,
  TargetPolicyOptions,
  WebhookResolver,
  checkWebhookTarget,
  classifyAddress,
  isIpLiteral,
} from './engine/webhook-policy';
export { AGENTS, PIPELINE_STATUSES, catalogStats, orchestrate } from './agents';
export {
  listCompanies,
  getCompany,
  upsertCompany,
  listApplications,
  upsertApplication,
  deleteApplication,
  loadRuntime,
  recoverRuntime,
  RUNTIME_STATE_VERSION,
  RuntimeState,
  RuntimeStateError,
  newId,
} from './persist';
export { createServer, startServer, ServerOptions } from './api/server';
export {
  OpenCodeGoClient,
  OpenCodeGoMessage,
  OpenCodeGoClientOptions,
  OpenCodeGoCompletion,
} from './ai/opencode-go';
export {
  createMetrics,
  percentile,
  routeLabel,
  RESERVOIR_SIZE,
  Metrics,
  MetricsSnapshot,
  RouteMetrics,
} from './api/metrics';
// T-051 — host integration surface: capability flags, the versioned contract
// descriptor and the stateless host adapter port (HD-014 DECIDED option B).
export {
  CAPABILITY_ENV_VARS,
  CAPABILITY_NAMES,
  CapabilityDisabledError,
  assertCapability,
  capabilityState,
  describeCapabilities,
  invalidCapabilityValues,
  isHostMode,
  parseCapabilityValue,
  requireCapability,
  resolveCapabilities,
  Capabilities,
  CapabilityName,
  CapabilityState,
  CapabilityValue,
} from './capabilities';
export {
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
  ContractCompatibility,
  HostContractDescriptor,
  HostContractOperation,
  HostOperationId,
} from './host/contract';
export { createHostAdapter } from './host/adapter';
export {
  HostAdapterDescription,
  HostAdapterOptions,
  HostDraftRequest,
  HostMatchRequest,
  HostPipelineRequest,
  HostReminderRequest,
  SalesOSGrantEnginePort,
} from './host/adapter';
export { requireProfileIdentity } from './profile';
export * from './product-ai-adapter';
