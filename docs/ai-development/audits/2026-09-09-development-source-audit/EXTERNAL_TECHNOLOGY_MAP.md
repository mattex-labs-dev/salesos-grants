# External Technology Map

Checked at: 2026-09-09
Trust note: dependency/license/release facts are T1/T2-level only where a source was read in this audit; otherwise mark `VERIFY_AT_IMPORT`. Always re-check license + last release before importing.

## 1. Open-source project candidates by category

| Project | Repository | License | Last release / activity | Maintenance | Security | Ecosystem | Maturity | Fit | Integration effort | Recommendation |
|---|---|---|---|---|---|---|---|---|---|---|
| json-rules-engine | github.com/CacheControl/json-rules-engine | ISC | active, moderate community | Medium | Low risk | JS | Mature | Low — current engine is already typed, timezone/currency-aware, zero-dep | High | DO_NOT_REUSE for core; consider only if rule authoring needs external DSL |
| Drools | github.com/kiegroup/drools | Apache-2.0 | active | High | mature | Java | Very mature | Low (different stack) | Very high | DO_NOT_REUSE |
| Casbin | github.com/casbin/casbin | Apache-2.0 | active | High | mature | multi-language | Mature | Medium | Medium | EVALUATE if RBAC/ABAC needed |
| SpiceDB | github.com/authzed/spicedb | Apache-2.0 | active | High | mature | Kubernetes/cloud | High | High for fine-grained authz | Medium-High | EVALUATE when tenant isolation is required |
| Oso | osohq.com | Apache-2.0 (older OSS) / commercial | active | High | mature | Rust/Python/Node | Medium | Medium | Medium | REVIEW license/terms before use |
| Keycloak | github.com/keycloak/keycloak | Apache-2.0 | active | Very high | mature | JVM / multi-platform | Very mature | High | High | EVALUATE for real SSO/SCIM |
| Ory Kratos/Hydra | ory.sh | Apache-2.0 | active | High | mature | Go | High | High | High | EVALUATE for identity |
| OpenFeature | openfeature.dev | Apache-2.0 | active | High | low risk | multi-language | High | High | Low | ADOPT if flags are introduced |
| Unleash | github.com/Unleash/unleash | Apache-2.0 | active | High | mature | Node/Go/Browser | High | High | Medium | EVALUATE if self-hosted flag server needed |
| OpenTelemetry | github.com/open-telemetry/opentelemetry-js | Apache-2.0 | active | Very high | mature | multi | Very mature | High | Medium | ADOPT for prod observability |
| Temporal | github.com/temporalio/temporal | MIT (verify current/enterprise terms) | active | Very high | mature | Go/TS | High | Medium-High (durable workflows) | High | EVALUATE only for production workflow/approval automation |
| Inngest / Trigger.dev / Hatchet | inngest.com / trigger.dev / hatchet.run | Apache-2.0 or commercial mix | active | High | medium | TS/Go | High | High for jobs/agents | Medium | EVALUATE when live dispatch/schedules exist |
| MCP SDK | modelcontextprotocol.io | MIT | active; donated to Linux Foundation AAIF | Very high | evolving | multi (TS/Python) | High | High | Medium | ADOPT for AI tool boundary |
| Meilisearch | github.com/meilisearch/meilisearch | MIT (core; commercial editions) | active | Very high | mature | Rust | Very mature | Low at 22 rows | Medium | NOT_NOW; reevaluate at scale |
| Typesense | github.com/typesense/typesense | GPL-3.0 (verify; commercial options) | active | Very high | mature | C++ | Very mature | Low at 22 rows | Medium | REVIEW license; NOT_NOW |
| Qdrant | github.com/qdrant/qdrant | Apache-2.0 | active | Very high | mature | Rust | High | Medium (semantic search) | Medium | EVALUATE with AI |
| pgvector | github.com/pgvector/pgvector | PostgreSQL | active | Very high | mature | SQL | High | Medium | Medium | EVALUATE if Postgres is adopted |
| Radix / shadcn/ui | radix-ui.com / ui.shadcn.com | MIT | active | Very high | mature | React | Very mature | Low (vanilla SPA) | High | PORT_WITH_CHANGES if React is adopted |
| cmdk / kbar | pacocoursey/cmdk / timc1/kbar | MIT | active | High | low risk | React | High | High | Medium | EVALUATE for command palette |
| Workbox | GoogleChrome/workbox | MIT | active | Very high | mature | web | Very mature | Low (no PWA requirement) | Medium | NOT_NOW |
| Tauri | tauri.app | MIT/Apache-2.0 | active | High | mature | Rust/web | High | Medium (desktop) | High | NOT_NOW |
| Electron | electronjs.org | MIT | active | Very high | mature | Node/web | Very mature | Medium (desktop) | High | NOT_NOW |
| node-ical / ical.js | github.com/jens-maus/node-ical / github.com/kewisch/ical.js | MIT | active | Medium | low risk | JS | High | Low — current `ics.ts` emits directly | Low | NOT_NOW |

## 2. Standards matrix

| Standard | Version | Relevance today | Status | Notes |
|---|---|---|---|---|
| OIDC | Core 1.0 | identity/SSO | SHOULD_ADOPT when external identity needed | prefer over custom sessions |
| OAuth 2.1 | current | API auth | SHOULD_ADOPT before public API | use PKCE, rotated refresh tokens |
| SCIM | 2.0 | enterprise directory | SHOULD_ADOPT for multi-tenant enterprise | no current users |
| WebAuthn / Passkeys | current | user auth | SHOULD_ADOPT for MFA/passkeys | no auth layer today |
| OpenAPI | 3.1 | API contract | SHOULD_ADOPT before public API | generate from routes/validation |
| JSON Schema | 2020-12 | data contract | SHOULD_ADOPT if schema grows | current TS validator is authoritative |
| CloudEvents | 1.0 | event envelope | SHOULD_ADOPT when events introduced | aligns with host contract event JSON |
| MCP | current | AI tool exposure | SHOULD_ADOPT | prevents model/vendor lock-in |
| OpenTelemetry | current | observability | SHOULD_ADOPT | zero-dep discipline means need to choose exporter later |
| WCAG | 2.2 | frontend accessibility | PARTIAL/ SHOULD_ADOPT | currently manual labels only |
| CSP | modern | browser security | SHOULD_ADOPT | no explicit CSP header |
| OWASP ASVS | 4.0.3/5.0 | API/security review | SHOULD_ADOPT before production | sidecar currently uses optional key, wildcard CORS |
| AsyncAPI | current | async contract | NOT_RELEVANT until events exist | optional |

## 3. Vendor / platform dependencies (current: none)

| Vendor | Use case | Dependency today | Edge case |
|---|---|---|---|
| none | zero runtime dependencies | none | This is a deliberate design choice. Any new vendor must be behind an abstraction/port and must not be required for the determinism-critical core. |

## 4. Security-relevant platforms to watch

- OpenAI/Anthropic/Google/Gemini model APIs (if T-017 starts) — provider-agnostic abstraction (LiteLLM/Portkey/Helicone style) to prevent lock-in.
- Cloud vendor hosting if sidecar is deployed — secret manager, reverse proxy, TLS.
- GitHub Actions — currently broken at job launch (BL-014); required-check config blocked until admin fixes.
