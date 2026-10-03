export type ProductAIQuality = 'cheap' | 'balanced' | 'best';
export type ProductAILatencyClass = 'interactive' | 'normal' | 'batch';
export type ProductAIDataPolicy = 'local_only' | 'eu' | 'approved_external';

export interface GrantsHostPrincipal {
  principalRef: string;
  tenantId: string;
  permissions: readonly string[];
  entitlements: readonly string[];
  workspaceId?: string;
  businessUnitId?: string;
}

export interface ProductAIExecutionPolicyV1 {
  stateful: boolean;
  durable: boolean;
  streaming: boolean;
  checkpointing: boolean;
  subagents: boolean;
}

export interface GrantsProductAIRequestV1 {
  contractVersion: 'v1';
  requestId: string;
  correlationId: string;
  causationId?: string;
  parentRunId?: string;
  principalRef: string;
  tenantId: string;
  productId: 'salesos-grants';
  workspaceId?: string;
  businessUnitId?: string;
  workload: string;
  capabilities: string[];
  quality: ProductAIQuality;
  latencyClass: ProductAILatencyClass;
  dataPolicy: ProductAIDataPolicy;
  inputRefs: string[];
  contextRefs: string[];
  outputSchemaRef?: string;
  allowedTools: string[];
  permissions: string[];
  entitlements: string[];
  budget?: {
    maxCost?: number;
    maxTokens?: number;
    maxModelCalls?: number;
    maxToolCalls?: number;
    maxDurationSeconds?: number;
  };
  execution: ProductAIExecutionPolicyV1;
  approvalPolicyRef?: string;
}

export interface GrantsProductAIIntent {
  requestId: string;
  correlationId?: string;
  causationId?: string;
  parentRunId?: string;
  workload: string;
  capabilities: readonly string[];
  quality?: ProductAIQuality;
  latencyClass?: ProductAILatencyClass;
  dataPolicy: ProductAIDataPolicy;
  inputRefs?: readonly string[];
  contextRefs?: readonly string[];
  requestedTools?: readonly string[];
  authorizedTools?: readonly string[];
  outputSchemaRef?: string;
  approvalPolicyRef?: string;
  execution?: Partial<ProductAIExecutionPolicyV1>;
  budget?: GrantsProductAIRequestV1['budget'];
}

export class GrantsProductAIAdapterError extends Error {}

const uniqueSorted = (values: readonly string[] = []): string[] =>
  [...new Set(values.filter((value) => value.trim().length > 0))].sort();

export function toSalesOSProductAIRequest(
  principal: GrantsHostPrincipal | undefined,
  intent: GrantsProductAIIntent,
): GrantsProductAIRequestV1 {
  if (!principal) {
    throw new GrantsProductAIAdapterError(
      'verified host principal is required; shared deployment API key is not a Product AI identity',
    );
  }
  if (!principal.principalRef.trim() || !principal.tenantId.trim()) {
    throw new GrantsProductAIAdapterError('principalRef and tenantId are required');
  }
  if (!intent.requestId.trim()) throw new GrantsProductAIAdapterError('requestId is required');
  if (!intent.workload.trim()) throw new GrantsProductAIAdapterError('workload is required');

  const requestedTools = new Set(uniqueSorted(intent.requestedTools));
  const allowedTools = uniqueSorted(intent.authorizedTools);
  if (allowedTools.some((tool) => !requestedTools.has(tool))) {
    throw new GrantsProductAIAdapterError('authorizedTools must be a subset of requestedTools');
  }

  const execution: ProductAIExecutionPolicyV1 = {
    stateful: false,
    durable: false,
    streaming: false,
    checkpointing: false,
    subagents: false,
    ...intent.execution,
  };

  return {
    contractVersion: 'v1',
    requestId: intent.requestId,
    correlationId: intent.correlationId ?? intent.requestId,
    ...(intent.causationId ? { causationId: intent.causationId } : {}),
    ...(intent.parentRunId ? { parentRunId: intent.parentRunId } : {}),
    principalRef: principal.principalRef,
    tenantId: principal.tenantId,
    productId: 'salesos-grants',
    ...(principal.workspaceId ? { workspaceId: principal.workspaceId } : {}),
    ...(principal.businessUnitId ? { businessUnitId: principal.businessUnitId } : {}),
    workload: intent.workload,
    capabilities: uniqueSorted(intent.capabilities),
    quality: intent.quality ?? 'balanced',
    latencyClass: intent.latencyClass ?? 'normal',
    dataPolicy: intent.dataPolicy,
    inputRefs: uniqueSorted(intent.inputRefs),
    contextRefs: uniqueSorted(intent.contextRefs),
    ...(intent.outputSchemaRef ? { outputSchemaRef: intent.outputSchemaRef } : {}),
    allowedTools,
    permissions: uniqueSorted(principal.permissions),
    entitlements: uniqueSorted(principal.entitlements),
    ...(intent.budget ? { budget: intent.budget } : {}),
    execution,
    ...(intent.approvalPolicyRef ? { approvalPolicyRef: intent.approvalPolicyRef } : {}),
  };
}
