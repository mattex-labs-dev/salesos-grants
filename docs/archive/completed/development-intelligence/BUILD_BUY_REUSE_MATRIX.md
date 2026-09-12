# Build / Buy / Reuse Matrix

Checked at: 2026-09-09
Scale: Build = effort we would invest; Own repo reuse = already built; OSS = mature package candidate; Vendor = commercial provider.

| Capability | Build | Own repo reuse | OSS | Vendor | Recommendation |
|---|---:|---|---:|---:|---|
| Grant catalog curation & validation | 1 | HIGH (`data/`, `src/catalog.ts`) | 0 | 0 | **KEEP/REUSE** — this is our differentiator (human-verified bilingual, `sources[]`, `checkedOn`, fail-closed facts). Do not outsource. |
| Eligibility rule engine | 1 | HIGH (`src/engine/match.ts`, `geo.ts`) | 0 | 0 | **KEEP/REUSE** — deterministic, typed, testable; OSS rules engines add generic DSL without domain semantics. |
| Currency/timezone-safe financial matching | 1 | HIGH (`src/types.ts`, `engine/match.ts`, `src/timezones.ts`) | 0 | 0 | **KEEP/REUSE** — no FX, fail-closed. Convert to shared package only when a second module needs it. |
| Application draft generation (SV/EN) | 2 | HIGH (`src/application/draft.ts`) | 0 | 0 | **KEEP/REUSE**; AI-assisted drafting is a future add-on, not a replacement. |
| Strategy, checklist, briefing, aid | 2 | HIGH (`src/engine/*`) | 0 | 0 | **KEEP/REUSE**; deterministic advisory artifacts. |
| Company profile capture | 3 | MEDIUM (`CompanyProfile`, `/v1/companies`) | 0 | 0 | **BUILD/EXTRACT** — mapping to SalesOS host is HD-014; do not let runtime JSON become sys-of-record. |
| Grants search/filter at 22 rows | 0 | HIGH (`/v1/grants?q=`, console filters) | 0 | 0 | **REUSE**; no search vendor needed now. |
| Semantic/AI grant matching | 4 | 0 | 1 (Qdrant/vector) | 2 | **BUILD/EVALUATE** — only after product scope; benchmark on own workloads first. |
| AI autofill of profiles (T-017) | 4 | 0 | 1 | 2 | **BUILD behind abstraction / EVALUATE** — hard requirement: provenance + no silent inferred facts + own evals. |
| Deterministic agents console | 1 | HIGH (`src/agents.ts`, `web/`) | 0 | 0 | **REUSE**; do not call it AI. |
| Live outbound webhooks/reminders | 3 | PARTIAL (`src/engine/dispatch.ts`) | 1 (Inngest/Trigger/Temporal/Task queue) | 0 | **BUILD only after HD-014**; add idempotency/retry/allowlist. |
| Auth (API key → OIDC/OAuth/SSO) | 3 | LOW (optional shared key) | 1 (Keycloak/Ory) | 0 | **ADOPT standard**, not custom, when external identity is needed. |
| Tenant isolation / RBAC / ABAC | 4 | 0 | 1 (SpiceDB/Oso/Casbin) | 0 | **BUILD/EVALUATE** — required before multi-tenant; pick one reference implementation. |
| Feature flags | 1 | 0 | 1 (OpenFeature + Unleash) | 0 | **ADOPT OpenFeature contract** when flags are introduced. |
| Workflow/approval engine | 4 | 0 | 1 (Temporal/Inngest/etc.) | 0 | **EVALUATE** for approval workflows; do not build a bespoke durable scheduler. |
| MCP interface | 2 | 0 | 1 (MCP SDK) | 0 | **ADOPT** when AI agent exposure begins. |
| Modular frontend/design system | 4 | LOW (vanilla SPA) | 1 (shadcn/Radix/cmdk) | 0 | **EVALUATE** only if React/module architecture is adopted; current console is intentionally build-free. |
| Command palette / keyboard UX | 2 | 0 | 1 (cmdk/kbar) | 0 | **EVALUATE** after data-entry UX is a bottleneck. |
| Observability | 2 | 0 | 1 (OpenTelemetry) | 0 | **ADOPT** before production. |
| Deployment/infra | 2 | 0 | 0 | 1 (Cloud provider sidecar) | **BUILD** only after HD-014; no deploy current. |
| Data pipeline for EU/national grant sources | 3 | 0 | 1 (scrapers/APIs) | 0 | **BUILD** as optional freshness tooling; keep Human fact gate. |
| CRM pipeline objects | 3 | LOW (`ApplicationRecord`) | 0 | 0 | **BUILD on SalesOS host** once HD-014 defines the contract. |

## Assessment summary

- **Differentiation**: legal-sourced bilingual catalog + strict fail-closed eligibility + provenance-carrying advice + Nordic coverage. This is what we should keep building.
- **Cost/time**: current zero-dependency deterministic core is cheap to maintain; adding OSS or vendors now would increase ops cost for small gain.
- **Security**: current sidecar is not production-safe for multi-tenant/public exposure. Fixing auth/tenant/dispatch is more valuable than adding features.
- **Lock-in**: avoid vendor lock-in by keeping AI/model calls behind an abstraction; adopt MCP for tool boundaries.
- **License**: all current import candidates are permissive (MIT/Apache) except Typesense (GPL-3 — review) and some Oso/Temporal enterprise terms; verify at import.
- **Data control**: keep customer data with SalesOS host (HD-014) and grants module stateless in production.
- **Operational burden**: defer workflow/search/vector/design-system until there is a concrete requirement.
