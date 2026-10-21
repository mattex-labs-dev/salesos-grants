# Production optimization backlog — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-11 — standalone scope and CI runner status reconciled.

Every item below was **discovered by comparing documentation against the running code**,
not invented. Priority uses the value model in the review brief: P0 security/data-loss,
P1 broken customer workflow or lost business, P2 high value, P3 medium, P4 polish.
Within a level, high value × confidence ÷ (effort × risk) wins.

Status lifecycle: `DISCOVERED → VERIFIED → PRIORITIZED → IN PROGRESS → TESTING → DONE`
(also `BLOCKED`, `SUPERSEDED`).

## Shipped this cycle (2026-09-11)

| ID | Title | Area | Priority | Benefit |
|---|---|---|---|---|
| T-038 | Closed windows must not be presented as actionable | PRODUCT / UX | **P1** | A call that closed on 2026-09-08 no longer ranks 3rd of 22 with “Sök – kraven är uppfyllda”, and next-actions never propose drafting or tracking it. Closed calls move below every submittable one; wording becomes “window is closed” / “prepare — opens later”. |
| T-039 | Catalog freshness report | AUTOMATION / PRODUCT | **P2** | Replaces a manual, point-in-time audit document with a deterministic report (CLI + `/v1/freshness` + console banner). 15 lines of shell output now answer “which rows are dead, closed or stale?” |
| T-040 | Profile validation + 5xx logging + CRM test coverage | RELIABILITY / DATABASE / TESTING | **P2** | Bad figures are rejected at the boundary instead of silently degrading every match to `needs-review`; server-side failures are diagnosable; the company/application surface is covered by tests. |
| T-040b | Webhook input validation + 5 s timeout | RELIABILITY / SECURITY | **P3** | `file:`-style URLs and nonsense thresholds are rejected; a hung webhook target can no longer hold an API request open indefinitely. |
| T-040c | Query-parameter validation (`days`) | API | **P3** | `?days=abc` returned an empty **200** list (indistinguishable from “no deadlines”); it is now a 400. |
| T-040d | Constant-time API key comparison | SECURITY | **P3** | Removes a timing side channel on `x-api-key` (SHA-256 + `timingSafeEqual`). |
| T-040e | Console default company id | UX / PRIVACY | **P4** | Removed the stale `formkok` default (a real customer identifier) from `web/app.js`. |
| T-041 | Correlation id + webhook host allowlist | OBSERVABILITY / SECURITY | **P2** | Every response carries `x-request-id` and the id appears in the 5xx log line; `SALESOS_GRANTS_WEBHOOK_HOSTS` can lock outbound webhooks to named hosts without breaking existing setups. |
| T-042 | Console empty state | UX | **P2** | A packaged install (no `data/companies`) no longer shows a bare error: the console offers a create-profile form and continues into the normal flow. Verified against a packaged-layout data dir. |

## Shipped 2026-09-12

| ID | Title | Area | Priority | Benefit |
|---|---|---|---|---|
| T-047 | Count-noun agreement in copy | UX / COPY | **P4** | "om 1 dagar", "1 dagar kvar", "1 stängda engångsutlysningar", "1 frågor", "1 days" and "1 questions" are gone: `countNoun()` in `src/i18n.ts` now drives deadline notes, the briefing, next-actions, the freshness summary and the console banner (sv + en), guarded by `test/plural.test.mjs`. |
| T-048 | CLI help completeness, `--days` contract and subcommand smoke tests | CLI / TESTING | **P3** | `strategy` and `calendar` were implemented but missing from `--help`; `reminders`/`calendar` accepted `--days abc` and silently reported "no deadlines" (the same defect T-040c fixed on the API). Both fixed; `test/cli.test.mjs` now smoke-tests all ten subcommands incl. the live `server` boot and the failure paths. |
| T-049 | Dead-export cleanup | DEVELOPER EXPERIENCE | **P3** | Removed `matchGrantAll` (`server.ts`) and the unused `EMPTY` exports (`persist.ts`, `outcomes.ts`); the documented `lib/index.js` surface is unchanged. |

## Shipped 2026-09-17

| ID | Title | Area | Priority | Benefit |
|---|---|---|---|---|
| T-051 | Host adapter boundary + capability flags | INTEGRATION / CONTRACT | **P2** | HD-014's reservations asked for a reserved flag mechanism and a narrow adapter contract; both shipped OFF by default (`SALESOS_GRANTS_HOST_ADAPTER_ENABLED`, `…RUNTIME_WRITES_ENABLED`, `…LIVE_DISPATCH_ENABLED`). `SalesOSGrantEnginePort` (match/draft/reminders/completeness/aid/strategy) is stateless and returns the **same answer** as `POST /v1/match`, so a host can integrate in-process or via the sidecar without a behavioural surprise. `GET /v1/contract` + `cli host-contract --verify` give the host a pinnable SHA-256 digest and a post-install assertion. Host mode refuses the local write surface unless explicitly enabled — the anti-"second CRM" rule. No live wiring, no migration, no secrets. |

## Shipped 2026-09-24 — production hardening continuation

| Area | State | Evidence |
|---|---|---|
| Public startup safety | **DONE** | Non-loopback binds and declared public origins now require API key, HTTPS origin, exact same-origin CORS, and `block-private` webhook policy. |
| Request abuse controls | **DONE / bounded** | `/v1/*` has an in-process source-address budget with `429`/`Retry-After`; edge/WAF enforcement remains required for public scale. |
| Webhook egress | **DONE / capability-gated** | Full URL validation, private/metadata-range policy, checked-address pinning, redirect refusal, dispatch serialization, durable idempotency rereads, and live-dispatch capability guard. |
| Runtime resilience | **DONE** | Liveness/readiness split, strict catalog parse diagnostics, request/body/keep-alive limits, graceful shutdown, static streaming, and stale-console hydration guards. |
| AI transport | **DONE / optional** | OpenCode requests now have bounded messages, provider URL validation, timeout, retry policy, and response-shape validation; no provider is enabled by default. |
| Supply-chain gate | **DONE locally / hosted run pending** | `npm audit --audit-level=high` is in CI and the local matrix; current production and full trees report zero vulnerabilities. The prior GitHub-hosted path was billing-blocked; the workflow now targets the Human-approved isolated `self-hosted, linux, x64` pool. First hosted run remains unverified (BL-014). |
| Deployment artifact | **DONE / not runtime-verified here** | Multi-stage non-root Dockerfile, runtime env example, liveness healthcheck, and persistent runtime volume guidance added; Docker is unavailable in this environment. |
| Runtime file confidentiality | **DONE** | The runtime directory is created/tightened to `0700` and state/backup documents are written with `0600`, including existing persistent volumes; regression coverage verifies the mode boundary. |
| Company-scoped outcome calibration | **DONE** | Match, compare and orchestration now filter local application outcomes by the requested `companyId` before learned score weights are applied; API and orchestration regressions prove no cross-company boost bleed. |
| Seed-company integrity | **DONE** | Malformed seed JSON and duplicate company identities now raise typed runtime-state errors; sorted-file order can no longer silently decide which profile wins. |
| Calibration parity | **DONE** | One company-scoped `learnWeightsForCompany()` helper is reused by API match/briefing/compare, orchestration and CLI match/briefing/strategy surfaces, preventing behavior drift between customer views. |
| CLI seed validation parity | **DONE** | Host-contract verification reuses the validated seed-company loader, so CLI verification cannot silently choose or skip malformed/duplicate profiles; spawned CLI regressions cover malformed JSON and duplicate IDs. |

## Open backlog

### P1 — Expired catalog rows (HD-016) — **decision taken 2026-09-11**
- **Area:** PRODUCT / DATA · **Status:** POLICY DECIDED (per-row fact review still Human-only)
- **Problem:** 2 of 22 rows have closed windows (`vinnova-test-demo-smf-2026` is non-recurring
  and therefore dead; `eurostars` is closed until the next call).
- **Evidence:** `node lib/cli.js freshness` (2026-09-11).
- **Value:** catalog accuracy is the product's core promise; a dead row wastes consultant time.
- **Risk of acting without the decision:** `AGENTS.md` §3.4 forbids agents from changing grant
  facts — inventing a new window is worse than leaving the row closed.
- **Decision:** keep the row with honest closed wording; update recurring rows when the next
  round is published and source-dated; the Human verifies each change against the primary source.
  No agent edits `data/grants/**` (AGENTS.md §3.4).
- **Customer impact now:** low — T-038 already prevents the row from being recommended.

### P2 — Host adapter contract: dormant under the current standalone scope
- **Area:** INTEGRATION · **Status:** DEFERRED by HD-014 (2026-10-10); no active CRM/DB integration work
- **Current scope:** the Human selected a restricted standalone sidecar. Do not connect a CRM, invent
  a vendor/schema, or treat `INFRA-TARGET-HOST-VERIFY-001` as an integration prerequisite. The
  separate public-host DNS/TLS/proxy/backup checklist remains operator-owned deployment work.
- **Shipped (T-051, 2026-09-17):** flags (default OFF), typed contract v1 with digest and
  compatibility rule, stateless port, `GET /v1/contract`, host-mode guards, CLI verification.
- **Reopen only with:** a new Human decision defining the host, identity/data boundary and persistence
  contract; the adapter remains dormant in the meantime.

### P1 — Hosted Actions signal and required checks (BL-014 / BL-003)
- **Area:** INFRASTRUCTURE · **Status:** PENDING first run on the Human-approved runner; external admin
  configuration still required for branch protection.
- **History:** GitHub-hosted jobs failed before any step because of an account billing/spending-limit
  annotation (run `37674536995`, 2026-10-07; `steps: []`). This was an infrastructure launch failure,
  not a repository test failure.
- **Current config:** `.github/workflows/ci.yml` targets the confirmed isolated/ephemeral labels
  `self-hosted, linux, x64`. The runner inventory API returns 403 here, so availability is not
  independently inspectable; the first hosted workflow run is the operational check.
- **Value:** merge-time signal and required checks are the governance contract in `AGENTS.md` §5.
- **Next:** execute the workflow on the approved runner and verify all six matrix jobs green; then
  have an authorized GitHub admin configure the required contexts. The local Node/TZ matrix is green
  but does not prove hosted-runner availability.

### P2 — Outbound webhook idempotency and IP policy (T-032 code complete)
- **Area:** SECURITY / RELIABILITY · **Status:** implemented and tested; real dispatch deferred by HD-014
- **Resolved (T-044/T-057):** `dispatchLog` idempotency, force-only resend, full URL validation,
  private/metadata-range blocking, checked-address pinning, redirect refusal, per-attempt timeout/retry,
  and serialized read-preview-send-record path. Public startup requires `block-private`; local demo
  default remains `off` for compatibility.
- **Current scope:** `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0`; no receiver, allowlist or queue is approved
  or required. Enabling real sends requires a new Human decision defining the receiver and operations.

### P3 — Metrics and dependency health beyond the correlation id
- **Area:** OBSERVABILITY · **Status:** RESOLVED for local/process scope; centralized export remains open · **Effort:** low-medium
- **Problem resolved:** the service now exposes liveness separately from dependency readiness; `/health` and `/health/ready` report runtime/catalog state and 503 on dependency failure, while `/health/live` remains dependency-free.
- **Resolved:** `/health` reports `runtimeState: ok|error` and answers **503** when the state file
  is unreadable, without leaking contents (6 tests in `test/api.test.mjs`).
- **Resolved (T-046, 2026-09-11):** `GET /v1/metrics` reports per-route count, 5xx count and
  latency (`avgMs`, `maxMs`, `p50Ms`, `p95Ms`) from a bounded in-memory reservoir (200 samples per
  route, at most 100 route labels). Route labels are coarse (`/v1/<resource>` or `/v1/<resource>/*`)
  so no identifier can leak, and the endpoint follows the same `x-api-key` rule as the rest of
  `/v1`. Nothing is persisted and no dependency was added.
- **Deliberately not done:** persistence and histograms across restarts, and an external
  metrics/OTLP exporter. Neither earns its keep until something consumes the numbers.

### P3 — Catalog is loaded once per server instance
- **Area:** PERFORMANCE / INFRASTRUCTURE · **Status:** RESOLVED (T-045, 2026-09-11)
- **Problem:** `createServer` called `loadGrants()` once; catalog corrections required a restart.
- **Evidence:** `src/api/server.ts` `const grants = loadGrants();`.
- **Resolved:** `catalogSignature()` (name + mtime + size, no reads) is checked on request behind a
  `SALESOS_GRANTS_CATALOG_REFRESH_MS` throttle (default 2000 ms, `0` pins to boot). A reload that
  fails validation keeps the last good catalog and only degrades `catalogState` in `/health`, so an
  edit can never take the service down. No admin endpoint, no restart, no new dependency.

### P3 — Brand/UI drift between `branding/` and `web/`
- **Area:** UX · **Status:** BLOCKED on D-04
- **Problem:** the shipped console uses its own pine/gold palette; the brand guide and
  `UI_IMPLEMENTATION.md` describe a different shell and platform components that do not exist here.
- **Recommended action:** decide after the host-shell question (HD-014) — see `decisions-required.md` D-04.

### P3 — Dead/undocumented exports — **resolved 2026-09-12 (T-049)**
- **Area:** DEVELOPER EXPERIENCE · **Status:** DONE (T-049, 2026-09-12)
- `matchGrantAll` re-export in `src/api/server.ts`, `EMPTY` in `src/persist.ts` and `EMPTY` in
  `src/engine/outcomes.ts` — none referenced anywhere — are removed. The documented
  `lib/index.js` surface (which never exported them) is unchanged; the internal `EMPTY` that
  `persist.ts` actually uses stays.

### P3 — Test coverage gaps outside the CRM surface — **resolved 2026-09-12 (T-048)**
- **Area:** TESTING · **Status:** RESOLVED (T-043 + T-048)
- **Resolved:** `/v1/briefing`, `/v1/aid`, `/v1/compare`, `/v1/orchestrate` and the dispatch
  dry-run preview are covered at the HTTP level (T-043); every CLI subcommand is now smoke-tested
  as a spawned process (`test/cli.test.mjs`, T-048), including the live `server` boot and the
  failure paths. (`recoverRuntime()` was already unit-tested in `test/persist.test.mjs` T-031 —
  an earlier version of this register claimed otherwise.)

### P4 — Copy polish — **resolved 2026-09-12 (T-047)**
- **Area:** UX · **Status:** DONE (T-047, 2026-09-12)
- Swedish countdown read "1 dagar" (should be "1 dag"); briefing used "om 1 dagar"; the
  freshness summary read "1 stängda engångsutlysningar"; the English side read "1 days",
  "1 questions" and "1 closed one-off calls".
- **Fix:** `countNoun(n, singular, plural)` in `src/i18n.ts` applied to deadline notes
  (`deadlines.ts`), the briefing (`briefing.ts`), next-actions (`agents.ts`), the freshness
  summary (`freshness.ts`) and the console banner (`web/app.js`). Guarded by
  `test/plural.test.mjs` (5 cases, mutation-checked).

## Dependency-aware execution sequence

```text
BL-014 / required checks (external)   ─┐
HD-014 host contract (Human)          ─┼─► T-032 (DNS-resolved IP policy only; idempotency shipped in T-044)
                                       ─┘
catalog accuracy ─► freshness report (T-039, informational per D-05) ─► per-row re-verification (Human fact gate, HD-016)
```
