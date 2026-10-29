# MASTER STATUS — verified 2026-10-29

**Repository:** `mattex-labs-dev/salesos-grants` · **Commit:** `5fa6d1f5f33c94a592608388ec24aeff417a9052` · **Version:** `@salesos/grants@0.3.0`

## 1. One-line status

> The code is production-grade; **recovery, alerting, packaging and deployment are not**. Verdict **NO-GO**, with a fully specified 9–13.5 day path to GO that requires **no new features**.

## 2. What is VERIFIED working

| Area | Evidence |
|---|---|
| Build | `npm ci` → 3 packages, 0 vulnerabilities |
| Type safety | `tsc --noEmit`, `strict: true` → clean |
| Lint | `scripts/lint.mjs` → PASS (2 web, 4 catalog, **252 tracked files scanned for credentials**) |
| Tests | **348/348 pass, 0 fail, 0 skipped** — executed independently in this sandbox |
| TZ independence | identical 348/348 under `TZ=UTC`, `Europe/Stockholm`, `Pacific/Auckland` |
| Coverage | **95.27 %** lines / **85.35 %** branches / **93.73 %** functions (gates 90/80/90) |
| Dependency audit | `npm audit --audit-level=high` → 0 vulnerabilities |
| OpenAPI | `openapi:check` → in sync, 30 paths; served live at `/v1/openapi.json` |
| CI | 54 lifetime runs; latest run `40798658162` → **6/6 jobs SUCCESS** on runner `grants-zbook-isolated-02` |
| Runtime | server boots; `/health/live` 200, `/health/ready` 200, `/health` 200 (`22 grants, 3 companies, 0 applications`) |
| Auth | `/v1/grants` → **401** without key, **200** with key |
| Fail-closed guard | `--host 0.0.0.0` without API key → **refuses to start** (observed) |
| Headers | CSP (no `unsafe-inline` in `style-src`), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `x-request-id` all observed on the wire; HSTS correctly omitted over http |
| Persistence safety | `test/persist.test.mjs` 18/18: corrupt state, `.bak` recovery, **stale-lock steal only when owner provably dead** |
| Snapshot primitive | `test/runtime-snapshot.test.mjs` 7/7: AES-256-GCM, tamper/wrong-key rejection, 0600/0700 enforcement |
| Packaging | `npm pack --dry-run` → 83 files, no `src/`, `test/`, `docs/`, `web/` leakage |

## 3. What is NOT verified or FAILED

| Finding | Severity | State |
|---|---|---|
| No proof of **populated** runtime restore; off-host timer failing; archives 118 B containing only `runtime/` | **P0** | **FAILED** |
| **No alerting** on backup failure — 2026-10-23 failure was silent | **P0** | **FAILED** |
| Snapshot key **escrow absent** → key loss = permanent data loss | **P0** | **FAILED** |
| Container image **never built**; compose never validated | **P1** | **BLOCKED** (no Docker here, no CI step) |
| Required checks **unset/unverifiable**; PR #11 merged 91 s after CI failure | **P1** | **BLOCKED (403)** |
| Runner isolation properties unverified; `ci.yml` triggers on every push to every branch | **P1** | **UNVERIFIED** |
| HEL1 DNS/TLS/proxy/`grants.salesos.se` unverified; deployed revision `036376e3…` ≠ `main` | **P1** | **UNVERIFIED** |
| Registers stale: claim "no hosted run yet" while 6/6 green runs exist | **P2** | **FAILED (docs)** |
| 14 of 15 non-main branches carry 0 unique work | **P2** | **FAILED (hygiene)** |
| No tags, no changelog, no release process | **P2** | **FAILED** |
| No tenancy/per-user auth (single shared key) | **by design** | HD-014 decision — blocks multi-customer use only |
| 12 sibling repositories + all infra nodes | — | **BLOCKED (403 / no route)** |

## 4. Task registry state (parsed from `TASKS.md`)

`53 DONE` · `4 BLOCKED` · `2 DEFERRED` · 59 task rows total.

Blocked tasks: `T-016` (more languages/countries — needs product scope), `T-017` (AI autofill — needs data-provider/legal scope), `T-018` (scoring calibration — needs real outcomes), `T-025` (GitHub Actions admin — **now partially actionable**, see `G-T03`), `T-014` (SalesOS persistence — **deferred by HD-014**), `T-032` real-send deployment (**deferred by HD-014**).

**No `DONE` task was reopened** — no regression evidence was found for any of them.

## 5. Pull requests and issues

| # | Type | State | Assessment |
|---|---|---|---|
| 12 | PR (draft) | OPEN | 12/12 checks green; author's own "NOT READY FOR PRODUCTION" gates are accurate — keep draft |
| 1,2,4,5,7,9,10,11 | PR | MERGED | Verified |
| 11 | PR | MERGED | **Merged 91 s after its CI failed** → `main` red for 24 min. Process defect (§`pull-request-audit.md` §3) |
| 3 | Issue | OPEN | Valid P0 recovery gate — keep open |
| 6 | Issue | OPEN | Valid P0 backup incident — keep open |
| 8 | Issue | OPEN | Functionally superseded (runner works); isolation half remains unverified — narrow, don't close |

## 6. Branch state

16 refs. `main` + `feat/official-grants-sources` (PR #12, **6 unique files**) + `arena/01a0f67b` (**1** unique file) + **13 branches with 0 unique files**.

## 7. Ecosystem scope — the honest headline

| Metric | Value |
|---|---|
| Repositories named in scope | 15 |
| Repositories this session could read | **1** (`salesos-grants`) |
| Repositories returning **403** (exist, unreadable) | **12** |
| Repositories returning **404** (identity unconfirmed) | **2** (`MATTEX-SUITE`, `nova-release-v1.5`) |
| Infrastructure nodes reachable | **0** of 3 (MATTEX, ZBOOK, HEL1) |
| Ecosystem-wide readiness | **NOT ASSESSED** |

The master prompt's PR #72 requirement (and by extension #126, #87, #94, #97, #103) **cannot be evaluated in this session** because those PRs belong to `mattex-labs-dev/salesos`, which returns 403. That gate is recorded as `X-01`, status **NO-GO / NOT ASSESSED**, and must not be treated as satisfied.
