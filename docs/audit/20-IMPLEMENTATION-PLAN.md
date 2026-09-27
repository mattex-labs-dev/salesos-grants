# 20 — Implementation plan

> **Status:** fryst ögonblicksbild från auditen 2026-09-21. Den **aktiva** planen — med systemkarta och
> en avstämning av vilka risker som faktiskt stängts sedan dess (T-056/T-057/T-059–T-063 samt
> defektpasset 2026-09-27) — är [`../DEVELOPMENT-PLAN.md`](../DEVELOPMENT-PLAN.md). Ändra inte den här
> filen för ny planering; den är auditbevis.

Planen är ordnad efter säkerhet, datarisk och trasiga produktionsvägar. Den är avsiktligt inte en lista med kosmetiska refaktoreringar. Estimat är relativa: S = dagar, M = veckor, L = flera veckor/koordinerad förändring.

## PHASE 0 — Blockers / security

### P0-1 — Definiera och verkställ public-deployment säkerhetsprofil

- **Task:** Gör osäker publik start omöjlig: explicit `production` profile kräver API/auth integration, restricted CORS, public origin, TLS proxy contract, rate-limit/edge och webhook egress policy. Håll loopback som default.
- **Reason:** SEC-001, SEC-002, SEC-004, INFRA-001.
- **Dependencies:** Infra owner och beslut om public host/edge.
- **Affected files/modules:** `src/api/server.ts`, `src/capabilities.ts`, deployment/IaC repo eller nya deploy artifacts, tests.
- **Risk:** Hög kompatibilitetspåverkan om gamla env saknas; gör explicit mode och migration guide.
- **Estimated effort:** M.
- **Acceptance criteria:** process vägrar public bind utan säker profile; unauthenticated public API smoke får aldrig CRUD/dispatch; CORS allowlist och egress tests passerar; deployment is config-as-code.

### P0-2 — Ersätt shared key med host identity, tenant och RBAC

- **Task:** Integrera SalesOS identity boundary; propagera principal/tenant/scopes; skydda varje stateful read/write/delete/dispatch på servern.
- **Reason:** AUTH-001, API-001, PRIV-001.
- **Dependencies:** Namngiven identity provider och beslut om system of record.
- **Affected files/modules:** ny authz middleware/service; `src/api/server.ts`; runtime/host boundary; console auth; tests.
- **Risk:** Hög produkt-/datamigrering.
- **Estimated effort:** L.
- **Acceptance criteria:** tenant A kan inte lista/läsa/matcha/mutera B; read/write/dispatch scopes testas; action audit innehåller actor/tenant/request id; per-user revoke fungerar.

### P0-3 — Stäng webhook SSRF- och side-effect-gap

- **Task:** Require production egress allowlist/private-block, lös DNS rebinding med proxy/pinned connect, inför subscription ownership/signing och approval för live dispatch.
- **Reason:** SEC-002, SEC-003.
- **Dependencies:** P0-1/P0-2 och notification/egress owner.
- **Affected files/modules:** `src/engine/webhook-policy.ts`, `src/engine/dispatch.ts`, server, infra egress proxy, tests.
- **Risk:** Kan bryta legitima interna hooks; explicit migration/allowlist krävs.
- **Estimated effort:** M-L.
- **Acceptance criteria:** private/metadata/rebound target kan inte nås; unauthorised user kan inte create/send/delete hooks; receiver verifierar signatur/event schema; all sends har audit record.

### P0-4 — Återställ hosted CI och required checks

- **Task:** Felsök GitHub Actions konto/org/runner-policy; aktivera required six-matrix checks; lägg SCA/secret scanning efteråt.
- **Reason:** CI-001.
- **Dependencies:** GitHub admin.
- **Affected files/modules:** GitHub settings, `.github/workflows/ci.yml`.
- **Risk:** External/admin.
- **Estimated effort:** S-M.
- **Acceptance criteria:** main run executes non-empty steps, 6/6 green; required checks syns i branch protection; failures block merge.

## PHASE 1 — Broken core functionality

### P1-1 — Besluta system of record och avveckla production JSON-CRM

- **Task:** Välj SalesOS/CRM eller dedikerad DB som owner för companies/applications/subscriptions; begränsa `src/persist.ts` till demo/cache eller implementera persistence-port.
- **Reason:** DATA-001, PRIV-001, AUTH-002.
- **Dependencies:** P0-2 och HD-014/host decision.
- **Affected files/modules:** `src/persist.ts`, `src/api/server.ts`, `src/host/adapter.ts`, data model, migration/integration tests.
- **Risk:** Hög data migration/integration risk.
- **Estimated effort:** L.
- **Acceptance criteria:** live customer state lämnar inte local JSON; tenant-safe transactions/backup/restore/audit demonstreras; adapter remains deterministic.

### P1-2 — Implementera faktisk deadline delivery som background workflow

- **Task:** Flytta dispatch från HTTP request till scheduler/queue med durable idempotency, retry/dead-letter och ownership-aware subscriptions.
- **Reason:** PROD-001, PERF-001.
- **Dependencies:** P1-1, P0-3, host/notification system.
- **Affected files/modules:** `src/engine/dispatch.ts`, server routes, ny worker/queue integration, ops docs/tests.
- **Risk:** External side effects; kräver rollout guard.
- **Estimated effort:** L.
- **Acceptance criteria:** scheduled due reminder occurs without browser/API call; retries do not block API; exactly-once/idempotency behaviour verified across restart; failed sends alert.

### P1-3 — Isolera eller eliminera global outcome weighting

- **Task:** Ta bort lokal implicit learning eller scope:a supplied weights till tenant/company med explainability.
- **Reason:** AUTH-002.
- **Dependencies:** P1-1/P0-2.
- **Affected files/modules:** `src/engine/outcomes.ts`, server/orchestrate, host contract, tests/docs.
- **Risk:** Ranking changes.
- **Estimated effort:** M.
- **Acceptance criteria:** no data from another tenant/company affects a match; output declares calibration source/version.

## PHASE 2 — Complete existing features

### P2-1 — Publicera ett verkligt API-kontrakt

- **Task:** Skapa OpenAPI/JSON schemas med auth/error/pagination/deprecation rules och generera/verifiera docs.
- **Reason:** API-002, DOC-002.
- **Dependencies:** P0-2 (auth model) och P1 state decision.
- **Affected files/modules:** new API schema, `src/api/server.ts`, README, contract tests.
- **Risk:** Medium compatibility.
- **Estimated effort:** M.
- **Acceptance criteria:** varje route i servern finns i spec, schema contract tests pass, docs table generated/current.

### P2-2 — Slutför observability och privacy operations

- **Task:** Central logs/metrics/traces, alerts, audit events, data classification, retention/export/deletion/runbooks.
- **Reason:** OBS-001, PRIV-001.
- **Dependencies:** P0-2/P1-1 and chosen infra.
- **Affected files/modules:** service/infra/integration docs.
- **Risk:** Medium.
- **Estimated effort:** M-L.
- **Acceptance criteria:** actor/audit trail for mutations/effects; alerts on readiness, webhook failures and latency; retention and DSAR/deletion owner documented/tested.

### P2-3 — Gör AI transport production-ready eller håll den internal-only

- **Task:** Välj central AI gateway eller add timeout/retry/budget/schema/redaction/citations and approval semantics.
- **Reason:** AI-001.
- **Dependencies:** AI governance and data classification.
- **Affected files/modules:** `src/ai/opencode-go.ts`, host interface, tests/docs.
- **Risk:** Medium data/cost risk.
- **Estimated effort:** M.
- **Acceptance criteria:** no LLM can decide eligibility/catalog facts; all calls bounded/auditable; structured output validated; opt-in consent/data policy documented.

## PHASE 3 — Architecture consolidation

### P3-1 — Split demo API from production host boundary

- **Task:** Explicitly label/demo-gate local runtime CRUD; let host adapter be production integration surface.
- **Reason:** CODE-001, DATA-001.
- **Dependencies:** P1-1.
- **Affected files/modules:** `src/api/server.ts`, `src/host/*`, README/deployment docs.
- **Risk:** Medium backwards compatibility.
- **Estimated effort:** M.
- **Acceptance criteria:** production build exposes only approved host API; demo mode documented/tested; no silent second CRM.

### P3-2 — Reconcile task/blocker documentation and source hierarchy

- **Task:** Resolve stale BL-018 wording, designate current docs, retain archival material as archive.
- **Reason:** DOC-001.
- **Dependencies:** governance owner.
- **Affected files/modules:** `BLOCKERS.md`, status/docs index.
- **Risk:** Low.
- **Estimated effort:** S.
- **Acceptance criteria:** remote branch claims match `ls-remote`; only one current task/blocker source is stated.

## PHASE 4 — Testing and reliability

### P4-1 — Add production-boundary contract tests and meaningful coverage measurement

- **Task:** Establish coverage baseline, then test public startup validation, authz tenant isolation, proxy/CORS, egress policy, queue restart and backup/restore.
- **Reason:** TEST-001.
- **Dependencies:** P0/P1 design.
- **Affected files/modules:** tests/CI/infrastructure test env.
- **Risk:** Low runtime, Medium setup.
- **Estimated effort:** M.
- **Acceptance criteria:** coverage published without arbitrary threshold; browser/proxy/host integration suite; security acceptance tests gate CI.

### P4-2 — Harden CI supply chain

- **Task:** Pin GitHub Actions to reviewed SHAs and run audit/secret/SAST/package smoke.
- **Reason:** CI-002.
- **Dependencies:** CI-001.
- **Affected files/modules:** `.github/workflows/ci.yml`.
- **Risk:** Low.
- **Estimated effort:** S.
- **Acceptance criteria:** checks run on main/PR; scan reports retained; package install smoke succeeds.

## PHASE 5 — Performance

### P5-1 — Measure then remove request-path blocking work

- **Task:** Benchmark catalog/runtime sizes and webhook fanout; move state/dispatch to chosen DB/queue; add pagination/bounds.
- **Reason:** PERF-001.
- **Dependencies:** P1-1/P1-2, observability.
- **Affected files/modules:** persistence/dispatch/API/infra.
- **Risk:** Medium.
- **Estimated effort:** M-L.
- **Acceptance criteria:** documented load profile; p95/SLO met; slow webhook cannot delay API response; list payloads bounded.

## PHASE 6 — UX/product completion

### P6-1 — Accessibility and user-facing operational states

- **Task:** Add focus management, ARIA live errors/loading, browser a11y tests and clear role/data-source labels.
- **Reason:** UX-001; avoids misleading “agent”/login semantics.
- **Dependencies:** P0-2 auth UX.
- **Affected files/modules:** `web/app.js`, CSS, browser tests.
- **Risk:** Low.
- **Estimated effort:** S-M.
- **Acceptance criteria:** keyboard route flows, screen-reader status handling and axe baseline pass.

### P6-2 — Align branding after host-shell decision

- **Task:** Resolve D-04, either consume shared SalesOS components/tokens or formally bless standalone style.
- **Reason:** UX-002.
- **Dependencies:** ecosystem UI decision.
- **Affected files/modules:** `web/`, `branding/`.
- **Risk:** Low.
- **Estimated effort:** M.
- **Acceptance criteria:** approved token source, visual regression review, no CSP regression.

## PHASE 7 — Optional improvements

### P7-1 — Asset provenance and package polish

- **Task:** create asset manifest/licenses; assess self-hosted fonts and optional packaging of console.
- **Reason:** SEC-005 and deployment/offline needs.
- **Dependencies:** brand/product decision.
- **Affected files/modules:** `web/assets`, branding docs, `package.json`.
- **Risk:** Low.
- **Estimated effort:** S.
- **Acceptance criteria:** every distributed asset has owner/license/origin; package boundary decision documented and testable.

### P7-2 — Catalog operational automation

- **Task:** build a reviewed source-refresh workflow after human fact-governance is accepted.
- **Reason:** DATA-002; current freshness report is informational only.
- **Dependencies:** source policy, human approval workflow.
- **Affected files/modules:** catalog tooling/docs/CI or operations system.
- **Risk:** Medium factual correctness.
- **Estimated effort:** M.
- **Acceptance criteria:** no fact changes auto-publish; source/date/reviewer evidence is captured; closed/dead catalog statuses remain honest.
