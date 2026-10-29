# RELEASE READINESS MATRIX — `salesos-grants`

**Commit:** `5fa6d1f5f33c94a592608388ec24aeff417a9052` · **Date:** 2026-10-29

## 1. Scoring method (and its limits)

Each dimension is scored 0–100 on *evidence obtained in this pass*, not on documentation claims.

- **90–100** — executed evidence, automated gate in CI, no material gap.
- **75–89** — executed evidence, minor named gap.
- **55–74** — partial evidence; a named subset unverified.
- **30–54** — design exists but the control is not proven in operation.
- **0–29** — absent, or a demonstrated failure.
- **`NOT ASSESSED`** — no evidence obtainable. **Never** scored as a pass.

Rules applied: missing evidence caps a dimension at 54; a P0 security/data-integrity failure caps the **overall** verdict regardless of the numeric average; no dimension is scored from a document without a matching command or observation.

## 2. Scorecard — `salesos-grants`

| Dimension | Score | Basis (evidence) | Gaps |
|---|---|---|---|
| Architecture | **92** | Clean layering `engine`/`api`/`persist`/`host`; no circular deps; CODE-001 split is behaviour-neutral; 0 runtime dependencies; explicit capability-flag boundary | Dormant host adapter is a designed-but-unexercised integration path |
| Implementation completeness | **88** | 53/59 registry task rows DONE; 22-grant catalog across SE/DK/NO/FI; match, draft, deadlines/ICS, strategy, pipeline, reminders, freshness, dispatch all present and tested | 4 tasks blocked on scope/admin access + 2 deferred by HD-014; PR #12 importer unfinished by design |
| Test coverage & reliability | **90** | 348/348 pass, independently reproduced; TZ parity across UTC/Stockholm/Auckland; coverage 95.27/85.35/93.73 vs gates 90/80/90 | No container test, no proxy integration test, no load test, `npm pack` not in CI |
| CI/CD readiness | **72** | 54 runs; latest 6/6 green on `grants-zbook-isolated-02`; SHA-pinned actions; read-only token; matrix read from `ci.yml` by `ci-local.sh` | Required checks unverifiable (403) → PR #11 merged on failing CI; runner isolation unverified; no image build step; no release/versioning/tagging |
| Security | **78** | Fail-closed public guard (observed refusal to start); CSP/HSTS/nosniff observed on wire; header-injection resistance; 401/200 auth verified; constant-time compare; SSRF policy mandatory when public; `npm audit` clean; credential scan in lint | Single shared key + no tenancy (by HD-014 decision, blocks any multi-customer use); no alerting; webhook allowlist optional; log retention/PII policy undeclared |
| Integration readiness | **58** | `/v1/contract` pinnable digest + `host-contract --verify`; adapter returns parity with `POST /v1/match`; all host capabilities default OFF and enforced | SalesOS-side consumer is in a 403 repo → cross-repo contract unconfirmed; no end-to-end test across the boundary |
| Deployment readiness | **35** | Dockerfile is sound on inspection (multi-stage, non-root `node`, no secrets in layers, healthcheck, `--ignore-scripts`); compose binds `127.0.0.1:3111`, named volume, env_file | **Image never built** (no Docker here, no build step in CI); compose config never validated; DNS/TLS/proxy unverified; no registry pinning; no rollback rehearsal |
| Operational readiness | **28** | Health/live/ready all 200; structured JSON logs; metrics; graceful drain; runbooks exist | **No working backup** (timer fails, archives 118 B, no populated restore ever proven); **no alerting** (failure was silent); no restore drill; no retention policy; no key escrow → key loss = permanent loss |
| Documentation | **85** | Unusually strong: task registry, blocker register, decision register, per-document status index, evidence-bearing status log, honest limitation statements, audits archived | Registers stale on BL-014/BL-003 (claim "no hosted run" while 6/6 green runs exist); `docs/PRODUCTION-TODO.md` orphaned on a dead branch; no changelog |
| **Aggregate (unweighted mean)** | **69.6** | — | — |

## 3. Verdict

# **NO-GO for production**

Aggregate 69.6 is not the reason. The **override rule** applies: a P0 data-integrity failure exists (no proven recovery of populated customer data) plus a P0 operational failure (silent backup failure, no alerting).

### Blocking reasons (each independently sufficient)

| # | Blocker | Dimension |
|---|---|---|
| B1 | No demonstrated restore of **populated** runtime data; off-host timer failing; archives contain no state files | Operational |
| B2 | No alerting on backup/restore failure — the 2026-10-23 failure was silent | Operational |
| B3 | Container image never built and never tested; compose topology never validated | Deployment |
| B4 | Required merge checks not configured (unverifiable) — a PR merged 91 s after red CI | CI/CD |
| B5 | Production host (DNS/TLS/reverse proxy/`grants.salesos.se`) unverified | Deployment |
| B6 | Snapshot key escrow absent → key loss is unrecoverable data loss | Operational/Security |

## 4. Secondary verdict — `CONDITIONAL GO` for restricted internal pilot

Permitted **only** if every condition holds, and only against a **synthetic or empty** runtime:

1. Runtime is empty or synthetic; **no real customer data** (`runtimeWrites` stays `0`).
2. `hostAdapter` and `liveDispatch` stay `0`.
3. Loopback bind behind the TLS proxy; public origin + CORS exactly equal; `block-private` webhook policy set.
4. API key from a secret manager, ≥32 bytes, never in Git.
5. Operator understands that the deployment is **single-tenant, single-key** by decision.
6. Human explicitly accepts that backup/restore is not yet operational.

Under those conditions the technical core is genuinely production-grade *for a pilot*.

## 5. Exact work to convert NO-GO → GO

| Gate | Work | Task IDs | Effort |
|---|---|---|---|
| B1 | Repair the off-host timer's remote enumeration (null-delimited / fixed allowlist), fail closed on malformed entries, adopt `runtime-snapshot.cjs` as the archive format, prove **verify + restore of populated synthetic data** end-to-end, then a drill under a non-prod write barrier | `G-T04`, `G-T05`, `G-T06` | 3–4 days |
| B2 | Emit backup success/failure to an alerting sink; add daily freshness check; alert on missing/failed run and on archive < expected size | `G-T07` | 1–2 days |
| B3 | Add `docker build` + image smoke (`/health/live`, `/health/ready`, `/v1/contract`, non-root, read-only-rootfs where feasible) to CI; validate `docker compose config`; publish image with an immutable digest | `G-T08` | 1.5–2.5 days |
| B4 | Grant an admin-capable identity: verify runner isolation, register the six `build-test (node, tz)` contexts as **required**, enable "require branches to be up to date" and "dismiss stale approvals" | `G-T03` | 0.5 day (privileged) |
| B5 | Execute the public-host runbook on HEL1: DNS, cert + renewal, proxy header hygiene, confirm backend unreachable from internet, cutover + smoke | `G-T09` | 1–2 days |
| B6 | Key escrow procedure (two-custodian, offline), rotation runbook, and a documented restore test using the escrowed key only | `G-T10` | 1 day |

**Total to GO: ~9–13 engineering days**, of which ~1.5 days require a privileged human/admin identity and ~2 days require HEL1 access. Everything is verification and operations work; **no new product features are required for GO.**

## 6. Cross-repository readiness

| Repository / product | Readiness | Reason |
|---|---|---|
| `salesos-grants` | **NO-GO** | See §3 |
| `salesos` (Core) | **NOT ASSESSED** | 403. Includes PR #72 / #126 / #87 / #94 / #97 / #103. Master prompt's PR #72 rule stands: NO-GO until durable stale-writer protection, real failover, authorization boundaries, migrations, production-equivalent DB roles, rollback and independent review are each evidence-backed. |
| `nova-prospecting`, `marketing-ai`, `salesos-media-studio`, `salesos-rights`, `PropertyX`, `LegalOS` | **NOT ASSESSED** | 403 |
| `agent-infra`, `agent-console`, `mattex-dev-broker` | **NOT ASSESSED** | 403 |
| `synkrisis-core`, `synkrisis-web` | **NOT ASSESSED** | 403 |
| `MATTEX-SUITE`, `nova-release-v1.5` | **NOT ASSESSED** | 404 — identity unconfirmed |
