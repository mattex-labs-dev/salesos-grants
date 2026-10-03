import test from "node:test";
import assert from "node:assert/strict";
import {
  GrantsProductAIAdapterError,
  toSalesOSProductAIRequest,
} from "../lib/product-ai-adapter.js";

const principal = {
  principalRef: "user-1",
  tenantId: "tenant-5",
  permissions: ["grants.read", "grants.match"],
  entitlements: ["salesos-grants.ai"],
};

test("grants adapter requires verified host principal and never treats shared key as identity", () => {
  assert.throws(() =>
    toSalesOSProductAIRequest(undefined, {
      requestId: "req-1",
      workload: "grant_analysis",
      capabilities: [],
      dataPolicy: "eu",
    }),
  GrantsProductAIAdapterError);
});

test("grants adapter maps explicit host principal to Product AI v1", () => {
  const mapped = toSalesOSProductAIRequest(principal, {
    requestId: "req-1",
    correlationId: "corr-1",
    workload: "grant_analysis",
    capabilities: ["reasoning", "structured_outputs"],
    dataPolicy: "eu",
    inputRefs: ["company:c-1", "grant:g-1"],
    requestedTools: ["grants.read_catalog", "grants.write_draft"],
    authorizedTools: ["grants.read_catalog"],
  });
  assert.equal(mapped.contractVersion, "v1");
  assert.equal(mapped.productId, "salesos-grants");
  assert.equal(mapped.tenantId, "tenant-5");
  assert.deepEqual(mapped.allowedTools, ["grants.read_catalog"]);
  assert.equal("provider" in mapped, false);
  assert.equal("model" in mapped, false);
  assert.equal("runtime" in mapped, false);
});

test("grants adapter cannot widen tool scope", () => {
  assert.throws(() =>
    toSalesOSProductAIRequest(principal, {
      requestId: "req-1",
      workload: "grant_analysis",
      capabilities: [],
      dataPolicy: "eu",
      requestedTools: ["grants.read_catalog"],
      authorizedTools: ["grants.dispatch_webhook"],
    }),
  /subset/);
});

test("grants adapter defaults to non-durable non-agentic execution", () => {
  const mapped = toSalesOSProductAIRequest(principal, {
    requestId: "req-1",
    workload: "classification",
    capabilities: ["structured_outputs"],
    dataPolicy: "approved_external",
  });
  assert.deepEqual(mapped.execution, {
    stateful: false,
    durable: false,
    streaming: false,
    checkpointing: false,
    subagents: false,
  });
});
