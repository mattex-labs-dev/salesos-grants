# Cross-Repo Reuse Map

Checked at: 2026-09-09
Context: only one accessible Git repository (`salesos-grants`). The SalesOS host/CRM repo is **not present** in this workspace/account and is not configured as a Git remote; its existence is only inferred from README/HD-014 and must be confirmed by the Human.

## 1. Reusable capabilities already built in `salesos-grants`

| Capability | Exact path | Tests | Maturity | Domain coupling | Security | Reuse recommendation |
|---|---|---|---|---|---|---|
| Strict bilingual grant catalog validator | `src/catalog.ts` | `test/catalog-validation.test.mjs` | HIGH | Medium (grant schema) | none (pure) | DIRECT_REUSE |
| Eligibility rule engine (hard/soft/unknown, strict eq, no coercion, implicit geography) | `src/engine/match.ts`, `src/engine/geo.ts` | `test/match.test.mjs`, `test/nordic-catalog.test.mjs` | HIGH | Medium | none | DIRECT_REUSE |
| Currency- and timezone-safe monetary rules | `src/engine/match.ts`, `src/timezones.ts` | `test/currency.test.mjs`, `test/deadlines.test.mjs` | HIGH | Medium | none | DIRECT_REUSE |
| Deadline/urgency + ICS | `src/engine/deadlines.ts`, `src/engine/reminders.ts`, `src/engine/ics.ts` | `test/deadlines.test.mjs`, `test/ics.test.mjs` | HIGH | Low | none | DIRECT_REUSE |
| Application draft generator (SV/EN) | `src/application/draft.ts` | `test/draft.test.mjs` | HIGH | Medium | none | DIRECT_REUSE |
| Strategy / report / checklist / briefing | `src/engine/strategy.ts`, `src/engine/briefing.ts`, `src/engine/checklist.ts` | `test/strategy.test.mjs` | HIGH | Medium | none | DIRECT_REUSE |
| Local durable runtime state (versioned JSON, lock, fsync, atomic rename, recovery) | `src/persist.ts` | `test/persist.test.mjs` | HIGH | Medium | shared-owner only | DIRECT_REUSE + EXTRACT_AND_GENERALIZE if reused outside grants |
| HTTP API + static SPA server (zero deps) | `src/api/server.ts`, `src/api/static.ts` | `test/api.test.mjs` | HIGH | Medium | internal sidecar only | REFERENCE_PATTERN |
| Deterministic 7-agent orchestration | `src/agents.ts` | `test/api.test.mjs` | MEDIUM | Medium | none | DIRECT_REUSE inside module; do not sell as "AI agents" |
| i18n map | `src/i18n.ts`, `src/types.ts` | via tests | HIGH | Low | none | DIRECT_REUSE |
| CLI | `src/cli.ts` | smoke | MEDIUM | Low | none | REFERENCE_PATTERN |

## 2. Capabilities NOT built yet but needed by the ecosystem

| Capability | Build/Own | OSS candidate | Reuse recommendation |
|---|---|---|---|
| Tenant isolation / RBAC/ABAC | Own only when SalesOS defines tenants | SpiceDB, Oso, Casbin, Ory | EXTRACT_AND_GENERALIZE from a future SalesOS host; do not build a bespoke authz engine yet |
| Feature flags | Own thin flag wrapper | OpenFeature + Unleash | STANDARDIZE_CONTRACT around OpenFeature |
| Durable workflow / reminders send | Own via host scheduler | Temporal / Trigger.dev / Inngest / Hatchet | KEEP_SEPARATE for now; evaluate when live dispatch is allowed |
| AI provider abstraction | Own adapter | LiteLLM/Portkey/Helicone + MCP | EXTRACT_AND_GENERALIZE when T-017/T-018 start |
| Search / vector search | Own synchronous filter for 22 rows | Meilisearch/Typesense; Qdrant/pgvector when semantic | REFERENCE_PATTERN; do not import a search stack at current catalog size |
| Design system / a11y primitives | Own or port | shadcn/ui, Radix, cmdk | PORT_WITH_CHANGES only if frontend moves to a component framework |
| Observability | Own small exporter | OpenTelemetry | STANDARDIZE_CONTRACT |
| Command palette / keyboard UX | Own | cmdk / kbar | PORT_WITH_CHANGES if adopted |
| PWA/desktop | Own later | Workbox / Tauri / Electron | NOT_PRIORITY_NOW |

## 3. Classification of cross-repo candidates

| Candidate | Source repo | Path | Reuse type |
|---|---|---|---|
| Company/CRM profile contract | expected SalesOS host | unknown | UNKNOWN — must be defined by HD-014 |
| Grant engine | salesos-grants | `src/engine/*` | DIRECT_REUSE |
| Local runtime persistence | salesos-grants | `src/persist.ts` | DIRECT_REUSE + EXTRACT_AND_GENERALIZE (only if moved to shared package) |
| API route pattern | salesos-grants | `src/api/server.ts` | REFERENCE_PATTERN |
| Host integration contract | salesos-grants | `docs/design/salesos-host-contract.v1.md` | REFERENCE_PATTERN — use as the HD-014 answer checklist |
| T-024 fact pack | stale remote branch | `origin/arena/01a07be0-salesos-grants:docs/design/t024-nordic-first-batch-fact-pack.md` | REFERENCE_PATTERN (preserve; do not merge branch) |
| Competing flat `*Local` profile model | stale remote branch | `origin/arena/01a07be7-salesos-grants` | DO_NOT_REUSE — superseded by nested `localFinancials` |

## 4. Duplicated platform functionality

At this point **only one implementation exists** in the accessible ecosystem; there is no cross-repo duplication to reconcile between owned repos. Duplication risk is instead with **vendor/OSS layers**: if SalesOS later adds its own authz, workflow engine, search or AI abstraction, avoid building a second implementation. Recommended stance: choose one reference implementation per domain capability and use it consistently.
