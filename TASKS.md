# TASKS.md — task register v2 for `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-11-17 — hardening, governance, ceremony/readiness, CI-parity, rollback-rehearsal (`R9`), staged recovery, and application boundary/`null`-clearing/static/ICS/CLI/console hardening slices through **PR #38 (`7936b71`)**, plus ICS RFC 5545 line-folding and `startServer` port-boundary validation, are **DONE**.
> Hosted six-job Node `{20, 22}` × `{UTC, Europe/Stockholm, Pacific/Auckland}` runs on `[self-hosted, linux, x64]` (`grants-zbook-isolated-02`) are verified green on `main` (run `43293477680` / `43293477872`, `2026-11-12`).
> Human resolved HD-014 in favor of the restricted standalone sidecar: T-014 and live dispatch remain deferred; capability flags (`hostAdapter`, `runtimeWrites`, `liveDispatch`) remain `false`.
> Open blockers (`BL-003`, `BL-014` narrowed, `BL-019`, `BL-020`) require GitHub Admin or ZBOOK/HEL1/MATTEX host execution, not code changes.

> **Plan:** systemkarta, riskavstämning och fasplan ligger i [`docs/DEVELOPMENT-PLAN.md`](docs/DEVELOPMENT-PLAN.md)
> (uppdaterad 2026-09-27). Det här registret äger uppgiftstillstånd och bevis; planen äger ordning och motiv.

_Generated 2026-09-07, reconciled through PR #39 (`62715ea`, 2026-11-20)._

This is the **authoritative task registry**. The pre-reset detailed register is archived at
`docs/ai-development/archives/TASKS-legacy-2026-09-07.md` for evidence/history only; do not use it
for task selection.

States: `BLOCKED` → `READY` → `IN_PROGRESS` → `REVIEW` → `DONE`, or `DEFERRED`/`DROPPED` by an explicit Human decision.
Do not start a task whose dependencies are not `DONE`, or whose `Blocked by` column references an
open `BL-`/`HD-` item. BL-014 is a GitHub-admin/runner blocker, not a local-code stop signal; local
work may continue, but merge confidence and required-check setup remain blocked until BL-014/BL-003
are closed.

## Current decision & status update — 2026-11-13

- **Grant-id & checklist-id integrity (2026-11-20):** `validateGrant` now enforces the URL-safe slug invariant on grant ids (`GRANT_ID_PATTERN`, `/^[A-Za-z0-9_-]{1,128}$/` — the same invariant `CompanyProfile.id` carries), so a malformed catalog row fails validation instead of becoming listed-but-unreachable; duplicate checklist item ids within one application are rejected by both API payload validation and runtime-state validation, since the console addresses checklist items by id.
- **ICS folding & port boundary (2026-11-17):** `toIcs()` now folds every content line to the RFC 5545 §3.1 75-octet limit without splitting escape pairs or multi-byte UTF-8 characters, and strips C0/DEL controls from text values; `startServer()` validates the resolved `port` option/`PORT` (integer 0–65535) with an actionable error instead of Node's internal `listen()` message or a silent ephemeral bind for `PORT=`.
- **Hosted CI & test totals:** `ci.yml` and `decision-documentation.yml` are green on `main` (`ef1720b`, run `43293477680` / `43293477872`) on ZBOOK (`grants-zbook-isolated-02`), with **590 Node tests + 32 Python tests** running in both CI and `scripts/ci-local.sh`, plus SHA-pinned workflow actions enforced by `scripts/lint.mjs`.
- **Application boundary, eligibility & console hardening (2026-11-13):** enforced URL-safe slug `CompanyProfile.id` (`/^[A-Za-z0-9_-]{1,128}$/`) + `requireProfileIdentity` on `POST /v1/companies` + `GET /v1/report` filename sanitization; closed a `null`-clearing bug where `derived.revenueOrBalance` evaluated cleared `revenue`/`balanceTotal` as `0 SEK` instead of `unknown` (`stripNullProfileFields` + `match.ts` null guards + console/API `null`-clearing); normalized `SALESOS_GRANTS_WEB_DIR`, blocked symlink traversal outside `webRoot()`, and added `HEAD` static asset support; escaped CR/CRLF in `.ics` exports; and hardened CLI flag/subcommand validation + console De Minimis headroom refresh.
- **Governance & node roles (`PR #28`–`#37`):** permanent `MATTEX → ZBOOK → HEL1` separation (`docs/governance/INFRA-ROLES-20261102-001.md`) is enforced by `scripts/check_node_roles.py`; material PRs require decision/status documentation via `scripts/decision-doc-gate.py --strict`.
- **Ceremony, readiness & staged recovery (`BL-014` / `#8`, `BL-020` / `#6`, `R9`):**
  - `backup-run.cjs` and sibling ops emitters write `ALERT_DELIVERED {...,"delivered":true}` on sink exit `0`, wired end-to-end into `close-blockers-remote.mjs`, `blocker-status.mjs`, and `release-readiness.mjs` (`R3`, `R5`–`R9` incl. `host-rollback.txt`).
  - `scripts/ops/rehearse-hel1-rollback.sh` now accepts parameterized `<base-dir> <candidate-dir>` (plus `--local` rehearsal mode), verifies `capabilities.hostAdapter === false` alongside `runtimeWrites` and `liveDispatch`, and emits `ROLLBACK_REHEARSAL_PASS` matching `release-readiness.mjs` `R9` (`T-RB-1`–`T-RB-3`).
  - `deploy/install-host.sh` strips surrounding quotes in `backup.env` values, cleans stale systemd drop-ins when reverted, supports `--root` staged verification, and refuses to declare `INSTALL_OK` or `--enable` timers if post-install `host-preflight.cjs` (`P-15`) fails (`T-INSTALL-5`). `compose.production.yml` drops all Linux capabilities (`cap_drop: [ALL]`).
  - ZBOOK container hardening template (`deploy/zbook-ci-runner.compose.example.yml`) and `--require-*` cgroup/`NoNewPrivs`/`CapEff` checks in `runner-isolation-check.cjs` are staged for `#8`.
  - MATTEX ciphertext-only `age` puller (`scripts/ops/pull-grants-age-offhost.py`) includes shell-free failure/staleness alerting into `alert-sink.cjs` (`offhost_backup_failed`, `offhost_backup_stale`), offline `--check-local-freshness`, and fail-closed `--retain-keep` (`>= 7`), paired with `OnFailure=` and freshness timer templates in `deploy/mattex-offhost-age-pull/` (`T-HOST-27`) for `#6`.
- **Catalog freshness (`HD-016` / `AGENTS.md` §3.4):** 6 of 22 catalog rows have closed 2026 windows (`vinnova-test-demo-smf-2026`, `eic-accelerator`, `interreg-oks`, `dk-innobooster-2026`, `energimyndigheten-cetpartnership-2026`, `eurostars`); all fail closed as non-actionable under `T-038` and are summarized for Human fact review in [`docs/catalog/FRESHNESS-REVIEW-20261112.md`](docs/catalog/FRESHNESS-REVIEW-20261112.md).
- **Queue state:** **No implementation task is `READY`** without Human scope/fact approval (`T-016`, `T-017`, `T-040` regional FI, or catalog rollover facts) or external admin/host execution (`BL-003`, `BL-014`, `BL-019`, `BL-020`).

---

## Historical snapshot — 2026-10-11

- Human resolved HD-014: restricted standalone sidecar, local persistent JSON volume, shared API key
  for trusted operators, no CRM write/per-user auth/tenant model, and real dispatch OFF. T-014 and
  T-032 real-send deployment are **DEFERRED**; a new Human decision is required to reopen them.
- Human approved existing self-hosted labels `self-hosted, linux, x64` and confirmed the runner
  pool is isolated/ephemeral for PR code. The workflow now uses those labels; first hosted-run
  availability/result remains to be verified. BL-014/BL-003 stay open. See `BLOCKERS.md` and T-025.
- The dated snapshots below are historical; the current queue states in §3 and task details govern.

---

## Current decision update — 2026-10-29 (recovery hardening delivered, operational proof pending)

The 2026-10-29 audit (`reports/ecosystem-audit-2026-10-29/`) marked this product
**NO-GO for production** on recovery grounds: no proven restore of populated data,
no alerting, no key escrow. The codeable half of that is now delivered on
`arena/445c46b3-salesos-grants` and verified locally:

| Delivered | Evidence |
|---|---|
| Repaired off-host enumeration (the 2026-10-23 root cause): NUL-delimited parsing, strict per-name validation, concatenation rejected not repaired | `scripts/ops/remote-enumeration.cjs`; `test/ops-remote-enumeration.test.mjs` (15 tests) |
| Scheduled backup runner: encrypted snapshot create **and verify**, manifest with counts/size/SHA-256, placeholder-key refusal, no overwrite | `scripts/ops/backup-run.cjs`; `test/ops-backup-run.test.mjs` (16 tests) |
| Off-host archive verification: enumeration + manifest size/SHA + authenticated decrypt + populated-state assertion | `scripts/ops/verify-remote.cjs`; tests T-BKP-6..10 |
| Freshness / missing-run detection with alert events | `scripts/ops/freshness-check.cjs`; `test/ops-freshness.test.mjs` (8 tests) |
| Populated synthetic restore drill with negative controls (tamper, wrong key, dropped record, no plaintext, no overwrite) | `scripts/ops/restore-drill.cjs`; `test/ops-restore-drill.test.mjs`; `node scripts/ops/restore-drill.cjs` → `RESTORE_DRILL_PASS`, 15/15 checks |
| Operator runbook | `docs/RUNTIME-BACKUP-OPERATIONS.md` |
| Container CI (separate workflow, `build-test` contract untouched) + readiness healthcheck + `no-new-privileges` | `.github/workflows/image.yml`; `compose.production.yml` |

Test total moved **348 → 393** (45 new). Lint, typecheck, `npm audit`, `openapi:check`
and the coverage gates are unchanged and green.

**What is still open, and why it is not code:**
`BL-020` (install the timers, wire a real alert sink, escrow the key, drill on the
host — needs host access and approval), `BL-019` (docker daemon unreachable for the
runner user, so the image is inspection-verified only), `BL-003` (required checks
need a GitHub admin), and `BL-014` isolation evidence. **`runtimeWrites` must stay
`0`** until `BL-020` closes with `RESTORE_DRILL_PASS` from the real environment.

## 1. Analysis snapshot (2026-09-08, post-PR #9 merge)

| Area | Finding |
|---|---|
| Current main | PR #9 is **MERGED**; `main` / `origin/main` = `de99616`. T-024, T-035 and T-037 are DONE. |
| Current branch | Fixed session branch `arena/01a0817e-salesos-grants`, based exactly on `de99616`; clean before T-036. |
| Local baseline | Node 22: `npm ci`, build and `npm test` under UTC, Europe/Stockholm and Pacific/Auckland are green: **141 pass / 0 fail / 0 todo** + legacy smoke (22 grants) in each timezone. |
| Integrated review work | T-030, T-029, T-031, T-033 and T-034 are **DONE** through merged PR #8 — and independently re-verified post-merge by **Audit #3** (13/13 probes, 119/119 × 3 zones, package boundary clean; `docs/ai-development/audits/2026-09-07-arena-audit-03.md`). BL-015 is closed. |
| Import reconciliation | Every **approved** candidate is imported: HD-012 batch 1 (`dk-innobooster-2026`, `no-innovasjonskontrakter-2026`, `no-skattefunn-2026`, `fi-sprint-grant-2026`) and HD-013 rows 1–2 (`vinnova-test-demo-smf-2026`, `energimyndigheten-cetpartnership-2026`). Nothing approved is missing. Watchlist items (LIFE, I3, Klimatklivet, IF25/IF26) correctly remain unencoded. |
| Current work | T-036 is DONE (PR #11). This session (2026-09-11) added **T-038** (closed windows are never ranked or recommended as actionable) and **T-039** (deterministic catalog-freshness report via CLI/API/console) on `arena/01a08e1b-salesos-grants`. Suite 156/156 in four timezones. |
| Open decisions/blockers | `HD-014` (host/CRM contract) and **HD-016 (expired catalog rows, opened 2026-09-11)** are open; **HD-015 is DECIDED**. `BL-014`/`BL-003` still block GitHub CI confidence. **`BL-017` (new): PR #10 is a stale unrelated-history branch that must not be merged — it would delete ~2 078 lines from `main`.** BL-015 is closed. |
| Catalog size | 22 rows: 16 SE/EU in `2026.json` + 6 Nordic across `dk|no|fi-2026.json`. |
| Queue conclusion | T-036 merged. **No implementation task is READY.** Regional FI (ev. T-040) needs a fresh source sheet + region vocabulary; T-032/T-014 await HD-014; T-018 awaits T-014; T-016/T-017 await product scope. The next decision the Human owes is **HD-014**. |

## 2. Selection order for `fortsätt`

1. Refresh remote metadata and reconcile any Human-merged work before claiming a task; never reset
   away unrelated user changes.
2. Pick the highest-priority READY task in the active queue below; P0 before P1, numeric ID only
   breaks ties.
3. Do **not** start deferred T-014/T-032 without a new Human decision. T-016/T-017 remain blocked on product scope; T-018 still depends on T-014 and real outcomes.
4. HD-012 and HD-015 are both DECIDED and their batches are encoded. Any **further** Nordic row
   (incl. regional FI) still requires a new sourced sheet + a new HD + Human facts review; HD-015
   Q3 pre-approved English canonical region tokens for the regional FI case only.
5. T-025 is for a GitHub-admin-capable Human/AI/model, not for this integration unless its
   GitHub permissions change.

### Prioritized active queue

| Order | Task | Priority | State | Why now / dependency |
|---:|---|---:|---|---|
| 0 | **T-056** fail-closed public exposure + explicit live dispatch | **P0** | **DONE (2026-09-21)** | Direct Human continuation request after the audit; local implementation of the unblocked portion of Phase 0 P0-1/P0-3. No identity, tenant, DNS/TLS or infrastructure claim. Evidence: `docs/integration/T-056.md`. |
| 0 | **T-057** DNS-pinned guarded webhook delivery | **P0** | **DONE (2026-09-21)** | Direct Human continuation request; resolves the local DNS-rebinding/redirect gap in Phase 0 P0-3 without choosing egress infrastructure or allowlisted internal hosts. Evidence: `docs/integration/T-057.md`. |
| 0 | **T-059** private local runtime-state filesystem boundary | **P1** | **DONE (2026-09-24)** | Direct continuation after persistence review; runtime directories are tightened to `0700`, state/backup files to `0600`, including existing volumes. Evidence: `src/persist.ts`, `test/persist.test.mjs`, and the shipped production-hardening backlog row. |
| 0 | **T-060** company-scoped outcome calibration | **P1** | **DONE (2026-09-24)** | Direct continuation after AUTH-002 review; match/compare/orchestration filter applications by requested company before learned weights are applied. Evidence: `src/agents.ts`, `src/api/server.ts`, `test/api.test.mjs`, and `test/strategy.test.mjs`. |
| 0 | **T-061** deterministic seed-company integrity | **P2** | **DONE (2026-09-24)** | Direct continuation after persistence review; malformed seed JSON and duplicate company IDs now fail explicitly instead of silently selecting the last sorted file. Evidence: `src/persist.ts`, `test/persist.test.mjs`, and `docs/audit/07-DATABASE.md`. |
| 0 | **T-062** calibration parity across API, agents and CLI | **P2** | **DONE (2026-09-24)** | Direct continuation after feature-parity review; briefing, match, compare, orchestration and CLI surfaces now reuse one company-scoped outcome-calibration helper. Evidence: `src/engine/outcomes.ts`, `src/api/server.ts`, `src/agents.ts`, `src/cli.ts`. |
| 0 | **T-063** CLI seed-company validation parity | **P2** | **DONE (2026-09-24)** | Direct continuation after seed-integrity review; host-contract verification now reuses `loadSeedCompanies()` instead of a second unvalidated file reader, so malformed/duplicate seed state cannot be silently skipped by the CLI. Evidence: `src/cli.ts`, `src/persist.ts`, and `test/cli.test.mjs`. |
| 0 | **T-058** reconcile stale remote-branch blocker documentation | **P3** | **DONE (2026-09-21)** | Direct Human continuation request; `git ls-remote` and merged PR evidence show the two historical BL-018 refs are gone, so current blockers/docs were corrected without touching GitHub settings or branches. |
| 0 | **T-055** Human answer sheet (decision round 2026-09-18) | **P1** | **MERGED (`8378017`) — historical** | Human answered HD-014 on 2026-10-10, then approved isolated/ephemeral labels `self-hosted, linux, x64` on 2026-10-11. Workflow updated; the first hosted run remains pending. The old sheet is retained at `docs/status/answers-needed-2026-09-18.md`. |
| 0 | **T-054** drop `unsafe-inline` from the console's style policy | **P3** | **MERGED (`8378017`)** | The registered T-052/T-053 debt, now closed: styling moved to classes in `web/styles.css` (utilities + 21 width buckets for the two dynamic bars), `style-src 'self' https://fonts.googleapis.com`, and source invariants in `test/console-style-policy.test.mjs` so inline styling cannot creep back. Two documented rendering changes (`.boot` padding preserved; body font now the design font). Evidence: `docs/integration/T-054.md`. |
| 0 | **T-053** console access key for a key-protected deployment | **P1** | **MERGED (`8378017`)** | The public deployment requires `SALESOS_GRANTS_API_KEY` (T-052 runbook §3), but the console sent no `x-api-key`: every `/v1/*` call 401ed, downloads were headerless anchors, and a 401 was presented as "create the first company profile". Now: unlock view (real form, key in `sessionStorage` by default, on disk only with consent, in-memory fallback), the key on every request and in no URL, downloads through `fetch`+blob, lock control, `apiKeyRequired` in `/health`. 10 tests + 6 mutation checks + a real end-to-end probe (`docs/integration/T-053.md`). |
| 0 | **T-052** public host serving (`grants.salesos.se`) | **P1** | **MERGED (`8378017`)** | HD-017 DECIDED 2026-09-18. Response policy + `PUBLIC_HOST`/`PUBLIC_ORIGIN`, HSTS, defensive request parsing (fixes a measured remote crash on a malformed `Host` header). Runbook: `docs/deployment/public-host-grants-salesos-se.v1.md`. Infra-side DNS/TLS/proxy remains agent-infra's lane. |
| 1 | T-032 outbound webhook security | **P1** | **DEFERRED (HD-014, 2026-10-10)** | Code is complete (T-032b/T-044/T-057). Live dispatch is explicitly off; public deployment must still set `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`. No receiver or allowlist is approved. |
| 2 | T-014 SalesOS persistence/channel integration | **P2** | **DEFERRED (HD-014, 2026-10-10)** | Human chose standalone operation; no SalesOS/CRM writes or migration are in scope. Reopen only with a new Human decision and host contract. |
| 3 | T-018 scoring calibration | **P2** | BLOCKED | Needs T-014/real outcomes |
| 4 | T-016/T-017 languages/AI autofill | **P3** | BLOCKED | Need Human product scope |
| 5 | (ev.) T-040 regional FI encoding | **P3** | READY-pending-scope | HD-015 Q2/Q3 answered: deferred, and English canonical region tokens approved for when it is done. Needs a fresh source sheet (three parallel 2026 tracks) + region vocabulary in DATA-MODEL before encoding. |
| 6 | Expired catalog rows (HD-016) | — | DECIDED | HD-016 (2026-09-11): rows stay with honest closed wording; recurring rows are updated when the next round is published and source-dated. Per-row re-verification is the Human's fact gate (AGENTS.md §3.4) — no agent task remains. |
| 7 | (ev. T-048) CLI smoke coverage for subcommands beyond `list`/`match` | **P3** | DONE (T-048) | Shipped 2026-09-12: `test/cli.test.mjs` covers all ten subcommands; `--days` validated; `--help` complete. |
| 8 | **T-051** host adapter contract + capability flags | **P2** | **MERGED (`8378017`)** | Contract/flags remain implemented with default-OFF behavior. HD-014 selected standalone operation (2026-10-10); the adapter stays dormant, with no live wiring. |

**Register note (2026-09-17):** T-050 was corrected from `IN_PROGRESS` to `DONE` on GitHub evidence
(PR #15 merged 2026-09-16); the residual `IN_PROGRESS` row was stale, not work in flight.

**Current queue (2026-10-11):** HD-014 is DECIDED for the restricted standalone model; T-014 and
real webhook dispatch are deferred. T-051's host adapter remains dormant; public deployment still
requires `block-private` and an operator-verified TLS/proxy/backup setup. T-018 still needs real
outcome data; T-016/T-017 need product scope; regional FI needs a fresh source sheet. No new
integration code is authorized. Hosted CI remains pending (BL-014/BL-003): Human approved
`self-hosted, linux, x64` and confirmed the pool is isolated/ephemeral for PR code; the workflow uses
those labels, but a successful hosted run and required-check configuration remain unverified.

---

## 3. Board

| ID | Title | State | Owner | Review | Depends on | Blocked by | PR / branch | Notes |
|---|---|---|---|---|---|---|---|---|
| T-058 | Reconcile stale remote-branch blocker documentation | DONE | Arena | Human review | Audit DOC-001 | — | `arena/01a0c162-salesos-grants` | **P3, 2026-09-21.** Static `BLOCKERS.md` claimed two unrelated remote branches were still live. `git ls-remote --heads origin` shows neither ref; PR #15/#16 evidence confirms their contents are merged. BL-018 is closed in current docs. No remote ref was changed or deleted by this task. |
| T-057 | DNS-pinned guarded webhook delivery | DONE | Arena | Human review | T-032b, T-056 | — | `arena/01a0c162-salesos-grants` | **P0, 2026-09-21.** Non-allowlisted `block-private` targets use their just-checked address through a pinned `http(s).request` lookup; guarded sends do not follow redirects, including explicit allowlist exceptions. No identity/RBAC, receiver signing, egress infra or schema change. Evidence: `docs/integration/T-057.md`; 283/283 full suite, CI-equivalent Node 20/22 × 3 TZ matrix 6/6. |
| T-056 | Fail-closed public exposure + explicit live dispatch | DONE | Arena | Human review | Audit baseline | — | `arena/01a0c162-salesos-grants` | **P0, 2026-09-21.** Public origin/non-loopback bind requires API key, explicit HTTPS same-origin CORS and `block-private` webhook policy at `createServer`/`startServer`; real dispatch requires the canonical `liveDispatch` flag in standalone and host mode. No deployment, identity/RBAC, schema or funding-fact change. Evidence: `docs/integration/T-056.md`; 282/282 full suite, CI-equivalent Node 20/22 × 3 TZ matrix 6/6. |
| T-001 | Governance bootstrap | DONE | Arena | Human | — | — | PR #1 ancestry | Governance files created; HD-000 accepted. |
| T-002 | Deterministic timezone-safe deadlines + tests | DONE | Arena | Human merge review | T-001 | — | PR #3 | Date math and test harness fixed. |
| T-003 | Node policy + `prepare` for git installs | DONE | Arena | Human merge review | T-001 | — | PR #3 | Node `>=20.11`, `.nvmrc` 22, `prepare` builds `lib/`. |
| T-004 | CI workflow matrix | DONE | Arena | Human merge review | T-002, T-003 | BL-014/BL-003 for required-check follow-up | PR #3 | Workflow exists; GitHub runner/admin failure tracked separately. |
| T-005 | Catalog validator = `Grant` type = README | DONE | Arena | Human merge review | T-002 | — | PR #3 | Validator/schema/docs aligned. |
| T-006 | Engine correctness: strict rules/geography/recommendations | DONE | Arena | Human merge review | T-005 | — | PR #3 | Binding semantics preserved: no type coercion; unknown stays unknown; bilingual recommendation. |
| T-007 | Catalog data corrections | DONE | Arena | Human merge review | T-005 | — | PR #3 + PR #6 notice | Deadlines/windows and sourced rule corrections; no Göteborg exclusion encoded per HD-005 Q6. |
| T-008 | Customer data & PII handling | DONE | Arena | Human merge review | — | — | PR #3 | Synthetic fixtures; private profile path remains gitignored. |
| T-009 | Remove `scripts/publish-github.sh` | DONE | Arena | Human merge review | — | — | PR #6 | Token/path publish script removed per HD-006. |
| T-010 | API hardening | DONE | Arena | Human merge review | T-005 | — | PR #6 | 400/401/413, API key, body limit, CORS env, loopback sidecar default. |
| T-011 | Docs alignment | DONE | Arena | Human merge review | T-005, T-006 | — | PR #3 | README/DATA-MODEL/ARCHITECTURE aligned to implemented behavior. |
| T-012 | Dead-code cleanup | DONE | Arena | Human merge review | T-006 | — | PR #3 | Dead code removed; public export surface preserved. |
| T-013 | Revert unsafe deploy artefacts | DONE | Arena | Human | — | — | PR #1 | Reverted direct-pushed deploy script/service. |
| T-014 | SalesOS persistence/channel integration | **DEFERRED** | — | Human decision | T-010, T-015, T-026 | New Human decision | — | HD-014 outcome 2026-10-10: keep standalone; no CRM persistence/channel or migration in current scope. |
| T-015 | Reminder preview/ICS/webhook local dispatch | DONE | Arena | Human merge review | — | — | PR #2 + PR #6 | Preview/ICS exists; retry semantics delivered in PR #6. |
| T-016 | More countries/languages beyond sv/en | BLOCKED | — | Arena | T-005, T-006 | Human prioritisation | — | Requires language and country product scope before implementation. |
| T-017 | AI autofill of `CompanyProfile` | BLOCKED | — | Arena | T-008, T-010 | Human prioritisation + data-provider/legal scope | — | Must preserve unknown semantics; no inferred facts stored silently. |
| T-018 | Scoring calibration from outcomes | BLOCKED | — | Arena | T-014 | T-014 | — | PR #2 added `ScoreWeights`/`learnWeights`; validation needs real outcomes. |
| T-019 | Region conditions / scalar string `eq` | DONE | Arena | Human merge review | T-006 | — | PR #6 (duplicate history in PR #4) | VGR region hard rules; strict string equality only. |
| T-020 | D11 Nordic investigation WP0/WP1 | DONE | Arena | Human merge review | T-005, T-007 | — | PR #5 | Investigation plan + Danish source sheet; no catalog data changes. |
| T-021 | September 2026 sourced catalog expansion | DONE | Arena | Human merge review | T-005, T-006 | — | PR #4 merged (`a84cd6e`) | Added only `vinnova-test-demo-smf-2026` + `energimyndigheten-cetpartnership-2026`. |
| T-022 | Task register v2 reset | DONE | Arena | Human merge review | — | — | PR #4 merged (`a84cd6e`) | Archived old verbose register; compact active queue; added HD-014. |
| T-023 | Nordic source sheets WP2/WP3 + HD-012 decision pack | DONE | Arena session `01a078e3` | Human merge review | T-020 | — | PR #7 merged to `main` (`18b16f0`) | Norway/Finland source sheets, HD-012 decision pack and Nordic prereq brief are integrated; no `data/grants/` changes. |
| T-024 | Nordic catalog first-batch encoding | DONE | Arena | Human merge review (merged) | T-023, T-029 | — | PR #9 merged (`de99616`) | HD-012 shortlist encoded as country files: DK Innobooster; NO Innovasjonskontrakter + SkatteFUNN; FI Sprint. |
| T-025 | GitHub Actions/required-check admin repair | BLOCKED | Human/admin-capable AI | Human | T-004 | BL-014, BL-003 | GitHub runner settings | Human approved existing isolated/ephemeral labels `self-hosted, linux, x64`; workflow now uses them. Inventory API is 403; first hosted run and required-check configuration remain pending. |
| T-026 | SalesOS host/CRM contract decision pack | DONE | Arena | Human merge review | T-010, T-015 | — | PR #4 merged (`a84cd6e`) | Historical decision pack retained; HD-014 later resolved 2026-10-10 for standalone operation, with no CRM wiring. |
| T-027 | Watchlist research pack for non-selected September leads | DONE | Arena | Human merge review | — | — | PR #4 merged (`a84cd6e`) | Docs-only watchlist; no active grants. |
| T-028 | Catalog freshness and rollover report | DONE | Arena | Human merge review | T-005 | — | PR #4 merged (`a84cd6e`) | Point-in-time report; no catalog data changes. |
| T-029 | Nordic full-model prerequisites before first country rows | DONE | Arena (explicit Human continuation request) | Human merge review (merged) | T-023, HD-012 | — | PR #8 merged (`2dc7f37`) | DKK/NOK, fail-closed currency blocks/rules, IANA window timezone, robust catalog tests; no catalog rows changed. |
| T-030 | Preserve exact deadline dates in ICS | DONE | Arena (explicit Human continuation request) | Human merge review (merged) | — | — | PR #8 merged (`2dc7f37`) | P0 fixed: reminders carry `closesOn`; ICS uses the exact source date with legacy fallback. |
| T-031 | Runtime-state durability and validation | DONE | Arena (explicit Human continuation request) | Human merge review (merged) | — | — | PR #8 merged (`2dc7f37`) | v1 validation, explicit backup recovery, locked atomic writes and overlap-safe API mutations. |
| T-032 | Outbound webhook security and idempotency | **DEFERRED** | — | Human decision | T-010, T-015 | New Human decision | — | HD-014 keeps real dispatch off; code is complete. Public startup still requires `block-private`; no receiver/allowlist is approved. |
| T-033 | Complete optional catalog-block validation | DONE | Arena (explicit Human continuation request) | Human merge review (merged) | T-029 | — | PR #8 merged (`2dc7f37`) | Optional blocks/ranges/dates/geo sets/URLs fail fast; 31-case matrix; no grant facts changed. |
| T-034 | Deterministic reports and test-command cleanup | DONE | Arena (explicit Human continuation request) | Human merge review (merged) | — | — | PR #8 merged (`2dc7f37`) | Injected `now` reaches reports/API; legacy signatures remain; smoke runs once under `npm test`. |
| T-035 | Nordic second-batch source sheet + HD-015 decision pack | DONE | Arena (explicit Human continuation request) | Human merge review | T-023 | — | `arena/01a07d4b-salesos-grants` · PR #9 (docs commit) | Docs-only: NO IPN + FI BF R&D proposed for batch 2; regional FI deferred pending region tokens; DK fail-closed; HD-015 opened. No `data/` changes. |
| T-036 | Nordic catalog second-batch encoding | DONE | Arena | Human facts review + merge (approved 2026-09-08) | T-035, T-029 | — | PR #11 merged | HD-015 DECIDED in full: `no-ipn-industri-og-tjenester-2026`, `fi-bf-rd-smf-2026` and the Eurostars IFD Danish-cap note. Sources re-fetched 2026-09-08. |
| T-037 | Cross-process lock steal/release race fix | DONE | Arena (explicit Human continuation request) | Human merge review | T-031 (merged) | — | `arena/01a07d4b-salesos-grants` · PR #9 | P0-class: dead-owner steal could unlink a reacquired live lock (lost update). Fix: identity re-verification before steal + owner-checked release + post-acquire verification. No grant facts. |
| T-038 | Closed application windows must not be presented as actionable | DONE | Arena | Human merge review | T-006 | — | `arena/01a08e1b-salesos-grants` | P1: a call that closed (e.g. 2026-09-08) still ranked above submittable ones with "Sök – kraven är uppfyllda", and next-actions proposed drafting it. Window state now drives sort + recommendation + next-actions. |
| T-039 | Catalog freshness report (CLI + API + console) | DONE | Arena | Human merge review | T-005 | — | `arena/01a08e1b-salesos-grants` | P2: replaces the manual point-in-time freshness doc with a deterministic report of dead/closed/stale rows. No catalog facts changed. |
| T-040 | API data-integrity, observability and CRM-surface test coverage | DONE | Arena | Human merge review | T-010 | — | `arena/01a08e1b-salesos-grants` | P2/P3: profile-shape validation (400 instead of silently degraded matches), 5xx-only structured error logging, http(s)+threshold validation and 5 s timeout on webhooks, plus tests for companies/applications/static/logging. |
| T-041 | Request correlation id + outbound webhook host allowlist | DONE | Arena | Human merge review | T-040 | — | `arena/01a08e1b-salesos-grants` | P2: every response carries `x-request-id` (echoed or generated) and it appears in the log line; `SALESOS_GRANTS_WEBHOOK_HOSTS` restricts outbound webhook targets when configured (D-03 choice). |
| T-042 | Console empty state: create the first company profile | DONE | Arena | Human merge review | T-040 | — | `arena/01a08e1b-salesos-grants` | P2: a packaged install ships no `data/companies`, so the console failed every company-scoped call. It now renders a create-profile form (POST `/v1/companies`) and continues into the normal flow. |
| T-043 | HTTP-level tests for the read surfaces + a health probe that can fail | DONE | Arena | Human merge review | T-041 | — | `arena/01a08e1b-salesos-grants` | P3: `/v1/orchestrate`, `/v1/briefing` (sv+en), `/v1/aid`, `/v1/compare` and the dispatch preview had no HTTP coverage; `/health` now reports `runtimeState: ok\|error` and answers 503 when the runtime state is unreadable. |
| T-046 | Request metrics for latency and volume | DONE | Arena | Human merge review | T-043 | — | `arena/01a08e1b-salesos-grants` | P3: the correlation id answers "what happened to this request" and `/health` answers "can it run", but nothing answered "is it slow, and where". `GET /v1/metrics` now reports per-route count/error/latency percentiles from a bounded in-memory reservoir, with no identifiers in route labels. |
| T-045 | Catalog reload without a restart | DONE | Arena | Human merge review | T-043 | — | `arena/01a08e1b-salesos-grants` | P3: `createServer` read `data/grants/*.json` once, so a catalog correction needed a restart. The catalog is now fingerprinted (mtime+size) and reloaded on change; an edit that fails validation keeps the last good catalog and only shows `catalogState: error` in `/health`. |
| T-044 | Webhook dispatch idempotency | DONE | Arena | Human merge review | T-040b | — | `arena/01a08e1b-salesos-grants` | P2: repeated dispatches posted the same deadlines every time. Each (hook, grant, closing date) is delivered once and recorded in `dispatchLog`; failed sends are not recorded and retry on the next run; `force: true` re-sends. DNS-resolved IP blocking stays gated by HD-014. |
| T-047 | Count-noun agreement in copy | DONE | Arena | Human merge review | — | — | `arena/01a0930f-salesos-grants` | P4: "om 1 dagar"/"1 dagar kvar"/"1 stängda engångsutlysningar"/"1 frågor" and their English equivalents agreed wrongly in number. `countNoun()` in `src/i18n.ts` now drives deadline notes, the briefing, next-actions, the freshness summary and the console banner; `test/plural.test.mjs` (5 cases). |
| T-048 | CLI help completeness, `--days` contract and subcommand smoke tests | DONE | Arena | Human merge review | — | — | `arena/01a0930f-salesos-grants` | P3: `strategy`/`calendar` were implemented but missing from `--help`; `reminders`/`calendar` accepted `--days abc` and silently reported "no deadlines". Help lists all ten subcommands, `--days` is validated (integer 1–3650) on `reminders`/`calendar`/`freshness`, and `test/cli.test.mjs` smoke-tests every subcommand incl. `server` boot and failure paths. |
| T-049 | Dead-export cleanup | DONE | Arena | Human merge review | — | — | `arena/01a0930f-salesos-grants` | P3: removed the unreferenced `matchGrantAll` re-export (`server.ts`) and the unused `EMPTY` exports (`persist.ts`, `outcomes.ts`). Documented `lib/index.js` surface unchanged; internal `EMPTY` used by `persist.ts` stays. |
| T-050 | Optional OpenCode Go client transport | DONE | OpenCode | Human merge review (merged) | — | — | **PR #15 merged** (`f8f81c3`, 2026-09-16T21:26:58Z) | P3: optional provider-only AI transport for host applications. `OpenCodeGoClient` in `src/ai/opencode-go.ts` with `complete()` method, exported from `lib/index.js`. No grant facts, no API change, no secrets. **Register corrected 2026-09-17 (Arena)** from GitHub evidence: the row still read `IN_PROGRESS` after the PR merged. Its historical squash-orphan branch was absent from the remote on 2026-09-21, closing BL-018; only descendant branches may be merged going forward. |
| T-055 | Human answer sheet for decision round 2026-09-18 | DONE | Arena | Human (answers the items) | — | — | **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z) | Aggregates what still needs a Human reply: the HD-014 register contradiction, HD-014 Q1–Q5, the console auth model, the webhook IP-policy deployment choice plus internal allowlist, bind strategy, infra-lane ownership, BL-003/BL-014 GitHub admin, PR #17 merge, the T-054 font change, a possible source-sheet cycle and ecosystem access. BL-018 branch cleanup is resolved by remote verification on 2026-09-21. Also lists what does **not** need an answer (HD-017, HD-016, T-032b/T-053/T-054). Per the repo's rules, nothing in it is decided by an agent. |
| T-054 | Drop `unsafe-inline` from the console's style policy (T-052/T-053 debt) | DONE | Arena | Human merge review (merged) | T-052, T-053 | — | **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z) | **P3 technical cleanup, debt closed.** 19 inline `style` attributes + one inline style block were the only reason `style-src` needed `'unsafe-inline'`. Now: utilities and 21 width buckets in `web/styles.css`, `widthClass()` in the console (5% quantisation on two 6px bars, both also shown as numbers), hero image and `.boot` padding moved into the stylesheet, cache-bust `v=4` shared by both assets, policy `style-src 'self' https://fonts.googleapis.com`. 6 tests + 7 mutation checks; two rendering changes documented rather than hidden (`.boot` unchanged, body font now the design font). |
| T-053 | Console access key for a key-protected deployment | DONE | Arena | Human merge review (merged) | T-052 | — | **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z) | **P1.** With `SALESOS_GRANTS_API_KEY` set the console was unusable: no `x-api-key` anywhere, headerless `/v1/report` and `calendar.ics` anchors, and a 401 rendered as the misleading "create the first company profile" view. Now: `web/app.js` key store (tab by default, disk only on consent, memory fallback), unlock view as a real form, `authHeaders()` on every request, downloads via `fetch`+blob, lock control, sv/en strings; `/health.apiKeyRequired` (boolean, never the key). An access key is a shared deployment secret, **not** per-user auth — recorded, not glossed over. Evidence: `docs/integration/T-053.md`. |
| T-052 | Public host serving (`grants.salesos.se`): response policy, proxy contract, remote-crash fix | DONE | Arena | Human merge review (merged) | — | — | **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z) | **P1, triggered by the Human host answer (HD-017).** Every response now carries one CSP + companion headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS when https), derived from the console's real needs; new `SALESOS_GRANTS_PUBLIC_HOST`/`_PUBLIC_ORIGIN`/`_FRAME_ANCESTORS`/`_HSTS`; `/health.publicOrigin`. **Defect fixed:** a malformed `Host` header threw outside the handler's try/catch — measured as a process exit (code 1) and a hung client; now answered (`400`/`200`) with the process alive. `/%zz` was `500` → now `404`. 12 tests, 7 mutation checks, live probes; no dependency, no schema change. |
| T-032b | Outbound webhook IP/metadata policy (code half of T-032) | DONE | Arena | Human merge review (merged) | T-041 | — | **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z) | **P1 security, shipped inert.** `src/engine/webhook-policy.ts` classifies the resolved address (loopback, RFC1918, link-local incl. metadata `169.254.169.254`, CGNAT, ULA, multicast, reserved/documentation/benchmarking, and IPv4 hidden in IPv6 via IPv4-mapped/NAT64/6to4) and refuses blocked targets at `POST /v1/webhooks` (400 with the reason) **and** before every dispatch send (no request is attempted; refused hooks are reported as `blocked: …`). Switch: `SALESOS_GRANTS_WEBHOOK_IP_POLICY` = `off` (default, byte-identical behaviour, no DNS query) \| `block-private`; an unrecognised value stays `off` and is reported in `/health`. `SALESOS_GRANTS_WEBHOOK_HOSTS` is the explicit exemption list. T-057 closes the former DNS-rebinding/redirect transport gap with pinned guarded connections; no dependency or schema change. |
| T-051 | Host adapter boundary + capability flags | DONE | Arena | Human merge review (merged) | — | — | **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z) | Contract and capability mechanism are retained but dormant under HD-014's 2026-10-10 standalone decision; no live wiring, migration or secret is enabled. |

---

## 4. Active and next-task details

### T-021 — September 2026 sourced catalog expansion

- **State:** DONE · **PR:** #4 merged as `a84cd6e` · **Owner:** Arena · **Review:** Human merge review
- **Scope:** Add only the HD-013-approved opportunities:
  - `vinnova-test-demo-smf-2026`
  - `energimyndigheten-cetpartnership-2026`
- **Must not:** Add LIFE, I3, Klimatklivet, Innovation Fund IF25 or IF26 as active catalog rows in this task.
- **Evidence:** PR #4 merged to `main` as `a84cd6e`; post-merge Audit #2 baseline is **62/0/0** + smoke under UTC, Europe/Stockholm and Pacific/Auckland.
- **CI caveat:** BL-014 zero-step GitHub Actions failure remains external/admin-level.

### T-022 — Task register v2 reset

- **State:** DONE via PR #4 · **Owner:** Arena · **Review:** Human merge review
- **Why:** The original `TASKS.md` had become a mixed board, incident log and merge-resolution journal. Agents need a compact active queue while preserving historical evidence.
- **Files:** `TASKS.md`, `docs/ai-development/archives/TASKS-legacy-2026-09-07.md`, `HUMAN-DECISIONS.md`, `BLOCKERS.md`, `docs/STATUS.md`, `.cursor/EXECUTION_STATUS.md`
- **Acceptance criteria:**
  - [x] Legacy detailed task register archived before replacement.
  - [x] New board separates DONE, REVIEW, BLOCKED and READY work and names the next autonomous READY tasks.
  - [x] Open PR #4 and PR #7 are represented without reopening the already-merged T-020. PR #7 later merged as T-023; this refresh records it as DONE.
  - [x] Existing blockers/decisions are preserved: BL-003, BL-014, BL-015, HD-012. HD-012 later became DECIDED and is recorded below.
  - [x] New SalesOS host/CRM contract gate is explicit as HD-014 for T-014; T-026 prepares the decision pack without live wiring.
  - [x] No product code or grant data changes are part of this task.
  - [x] Verification after register rewrite: `npm test` → 62 pass / 0 fail / 0 todo + legacy smoke (16 grants).

### T-023 — Nordic source sheets WP2/WP3 + HD-012 decision pack

- **State:** DONE · **PR:** #7 merged to `main` (`18b16f0`) · **Owner:** Arena session `01a078e3` · **Review:** Human merge review
- **Why:** T-020 delivered WP0/WP1 only. PR #7 continues the investigation with Norway/Finland source sheets and a concrete HD-012 decision pack.
- **Files from PR #7:** `docs/design/d11-sources-no.md`, `docs/design/d11-sources-fi.md`, `docs/design/d11-hd012-decision-pack.md`, `docs/design/t021-nordic-model-prereqs.v1.md`, governance docs.
- **Acceptance criteria:**
  - [x] Norway source sheet identifies Innovasjonskontrakter and SkatteFUNN as strong candidates, with IPN as harder-to-encode context.
  - [x] Finland source sheet identifies Business Finland Sprint and marks Tempo closed; regional development aid is not falsely nationalized.
  - [x] HD-012 decision pack gives a compact recommended answer for file naming, currencies, thresholds, timezone handling, EU de-dup and first batch.
  - [x] HD-012 outcome is recorded as DECIDED in `HUMAN-DECISIONS.md`.
  - [x] No `data/grants/` changes.
- **Merge note:** Integrated into this branch by merging `origin/main` before PR #4 merge.

### T-024 — Nordic catalog first-batch encoding

- **State:** REVIEW · **Owner:** Arena on explicit Human "run next tasks" continuation · **Review:** Arena + Human facts review · **Branch:** `arena/01a07d4b-salesos-grants` (PR #9).
- **Unblock:** BL-015 closed — T-029 full-model prerequisites merged to `main` in PR #8 (`2dc7f37`).
- **Scope:** Encode the HD-012 first shortlist only, in country files per HD-012 outcome 1:
  `dk-2026.json` (Innobooster), `no-2026.json` (Innovasjonskontrakter + SkatteFUNN),
  `fi-2026.json` (Sprint). `2026.json` is untouched; shared EU programmes are not duplicated.
- **Fact base:** the merged T-020/T-023 source sheets, re-verified against all four primary pages
  and the two binding Innobooster guideline PDFs on 2026-09-07 (the PDF read closes the WP1 gap
  "binding document not read page-by-page").
- **Encoding decisions (within HD-012):**
  - Amounts are structural: DKK 200 000–5 000 000 (Innobooster), NOK min 1 000 000
    (Innovasjonskontrakter), NOK cost-cap note + `fundingRate 0.19` (SkatteFUNN),
    EUR 75 000–100 000 + `fundingRate 0.75` (Sprint). No FX anywhere.
  - EU-SMV/small-company financial ceilings are **soft, EUR-tagged** rules against
    `derived.revenueOrBalance` (50 M€ / 43 M€ DK; 10 M€ FI). Soft severity means the
    non-expressible "omsättning **eller** balans" OR can never produce a false *ineligible*;
    labels quote the exact source rule and `watchFor` states that the funder's full definition governs.
  - Headcount is hard where the source is categorical: `employees < 250` (DK, binding PDF),
    `employees < 50` (FI prerequisite).
  - Windows: DK period 4 `2026-08-20`–`2026-10-15` + `Europe/Copenhagen` + kl-12:00 note;
    NO SkatteFUNN `opens 2026-01-01` + `Europe/Oslo` + guarantee-deadline note (rolling, no close —
    1 Sep is not a close date); FI Sprint `opens 2026-09-01` + `Europe/Helsinki` (continuous);
    NO Innovasjonskontrakter has no window at all (rolling).
  - Not machine-encoded (no honest DSL): DK 100 k/250 k DKK capital-or-profit criterion, CVR,
    pilot-customer ≥20 % contribution, FI team/equity/Business-ID prerequisites, Åland exclusion —
    all quoted in `watchFor`.
- **Acceptance criteria:**
  - [x] Only the four HD-012 shortlist rows are added; no other grant/company fact changed.
    Evidence: `data/` diff = three new files only; `test/nordic-catalog.test.mjs` asserts the exact
    single-country id set.
  - [x] Every row has `sources[]` from official pages (DK pool page + both binding PDFs; IN service
    page; RC utlysning + hvem + søk; BF call + portfolio news) and `checkedOn: 2026-09-07`
    from a same-day re-fetch of every primary URL.
  - [x] No FX, no note-only local-currency amounts, no note-only timezone workaround.
    Evidence: structural `amount.currency` DKK/NOK/EUR, EUR-tagged monetary rules, per-window
    IANA zones; `test/nordic-catalog.test.mjs` proves a DKK block cannot satisfy the EUR-tagged
    SMV rule and that the DK window closes at 23:59:59 Europe/Copenhagen.
  - [x] 16 established rows unchanged and still passing; validator accepts all 20 rows.
    Evidence: `loadGrants()` over four files; full suite green.
  - [x] Tests updated in the same PR with justification: new 11-case
    `test/nordic-catalog.test.mjs`; `test/match.test.mjs` P-5 histogram `ineligible 1 → 5`
    (the four Nordic rows are geography-ineligible for the SE proxy company).
  - [x] Docs updated: README (file layout + status), DATA-MODEL (country-file layout),
    ARCHITECTURE (20 rows, T-024 state), STATUS/TASKS/BLOCKERS/EXECUTION_STATUS.
  - [x] Pre-flight: `npm ci`, build, `npm test` **130/130** under UTC, Europe/Stockholm and
    Pacific/Auckland; `node lib/cli.js list` OK; no secrets; `git status` shows only task files.
- **Out of scope (needs new sourcing + Human facts review):** NO IPN, FI regional
  `yrityksen kehittämisavustus`, DK Innofounder/SMV:Digital, Eurostars DK national-cap note.

### T-025 — GitHub Actions/required-check admin repair

- **State:** BLOCKED/external · **Owner:** Human/admin-capable AI/model.
- **Why:** The previous GitHub-hosted `ubuntu-latest` path failed before any step due account billing/spending limit. Human approved an existing isolated/ephemeral runner with labels `self-hosted, linux, x64`; `.github/workflows/ci.yml` now targets it. Runner-list API access remains HTTP 403, so the first run is the availability check.
- **Next:** push the workflow change on this branch and verify a complete six-job run. Do not mark CI green until GitHub reports every matrix job succeeded.
- **Acceptance criteria:**
  - [ ] A run executes on the approved labels and all six `build-test (node, tz)` jobs complete green.
  - [ ] Required checks are configured by an authorized GitHub admin once a green signal exists.
  - [ ] BL-014 and then BL-003 are closed with evidence.

### T-026 — SalesOS host/CRM contract decision pack

- **State:** DONE via PR #4 · **Owner:** Arena · **Review:** Human merge review
- **Purpose:** Convert the vague T-014 remainder (“channel to SalesOS data”) into a narrow integration contract before any live persistence/webhook/customer data wiring.
- **Outputs:** `docs/design/salesos-host-contract.v1.md`, a recommended adapter boundary, auth/data-retention questions, and a no-secrets deployment stance.
- **Evidence:** implementation doc commit `2ee7be9`; baseline and post-doc `npm test` both 62/0/0 + smoke.
- **Must not:** Implement live persistence, transmit customer data, add secrets, or change API behavior.
- **Acceptance criteria:**
  - [x] Summarise current standalone/runtime capabilities from PR #2/PR #6. Evidence: doc §2.
  - [x] Propose 2–3 host integration options with trade-offs. Evidence: doc §5 (Options A/B/C).
  - [x] List the exact Human choices needed to close HD-014. Evidence: doc §8.
  - [x] No code/data changes beyond docs/governance. Evidence: only docs/governance files touched; no `src/**`, `data/grants/**` changes.

### T-027 — Watchlist research pack for non-selected September leads

- **State:** DONE via PR #4 · **Owner:** Arena · **Review:** Human merge review
- **Scope:** Create a docs-only watchlist for LIFE `LIFE-2026-CET-INDUSTRY`, I3 `I3-2026-INV1/INV2a`, Klimatklivet 2026/2027 and Innovation Fund IF26/IF25.
- **Must not:** Change `data/grants/**`, eligibility rules, deadlines, amounts or tests.
- **Evidence:** docs commit `3e0550a`; required reset/install/test leg and post-doc `npm test` were both 62/0/0 + smoke.
- **Acceptance criteria:**
  - [x] Primary-source URLs fetched/rechecked and recorded with date. Evidence: `docs/design/september-watchlist-2026-09.md` table + verification notes.
  - [x] Each item classified as `do-not-add`, `watch`, or `candidate-needs-HD` with the reason. Evidence: watchlist table.
  - [x] Any proposed future catalog row gets a new `HD-` question before implementation. Evidence: doc §Future-HD rule; no immediate row proposed.
  - [x] No private/customer data. Evidence: report uses only official public sources; no customer/profile files touched.

### T-028 — Catalog freshness and rollover report

- **State:** DONE via PR #4 · **Owner:** Arena · **Review:** Human merge review
- **Scope:** Audit the current catalog as data, without changing it: `checkedOn` ages, windows closing within 30/60/90 days, already-closed windows, recurring-window notes and source-review priorities.
- **Evidence:** docs commit `2dccf40`; required reset/install/test leg and post-report `npm test` were both 62/0/0 + smoke.
- **Acceptance criteria:**
  - [x] Produce `docs/design/catalog-freshness-2026-09.md` or equivalent.
  - [x] Use `loadGrants()` rather than raw `JSON.parse(data/grants/2026.json)`. Evidence: report §Probe evidence.
  - [x] Report-only: no catalog facts changed without Human confirmation. Evidence: only docs/governance files touched; no `data/grants/**`.
  - [x] Include command/evidence that the report script/probe ran on the current catalog. Evidence: report §Probe evidence and local `npm test`.

### T-029 — Nordic full-model prerequisites before first country rows

- **State:** DONE via merged PR #8 (`2dc7f37`) · **Owner:** Arena on explicit Human continuation request · **Review:** Human merge review
- **Implementation:** `f8bc2a4` (currency/profile/rules) + `4d646f4` (IANA windows/test cleanup).
- **Why:** HD-012 chose the full-model path before Nordic encoding. PR #7 documented this as `docs/design/t021-nordic-model-prereqs.v1.md`; this v2 register remaps it to T-029 to avoid colliding with PR #4's T-021 September expansion.
- **Scope:** Type/validator support for `DKK` and `NOK`; additive local-currency profile fields; fail-closed monetary rule/profile semantics; optional IANA timezone on `applicationWindow`; test cleanup away from brittle exact global grant-count locks; README/DATA-MODEL/ARCHITECTURE updates.
- **Acceptance criteria:**
  - [x] Existing SE/EU rows and API/CLI calls remain backward compatible. Evidence: all 16 unchanged rows + 74/74 full tests in three process zones; installed-package probe.
  - [x] Monetary comparisons only pass/fail when grant rule and profile values have compatible currencies; otherwise `unknown`. No FX path exists. Evidence: `test/currency.test.mjs`.
  - [x] Existing date behavior is unchanged without a per-window timezone (including exact legacy 23:59:59 boundary); FI/DK/NO rows can opt in to an IANA zone. Evidence: `test/deadlines.test.mjs` + five-zone focused matrix.
  - [x] Tests cover DKK/NOK validation, fail-closed currency mismatch, safe draft caps and timezone default/override behavior.
  - [x] No catalog/company data changed and no `dk-2026.json`, `no-2026.json` or `fi-2026.json` rows were added.

### T-030 — Preserve exact deadline dates in ICS

- **Priority/state:** P0 · DONE via merged PR #8 (`2dc7f37`) · implementation commit `83e5915`
- **Owner:** Arena on explicit Human audit-and-continuation request · **Review:** Human merge review
- **Finding:** A2-R1 in `docs/ai-development/audits/2026-09-07-arena-audit-02.md`.
- **Scope:** Add the catalog close date to `DeadlineReminder`; make `toIcs()` use that exact date.
  Keep a fallback for callers constructing legacy reminders with only `daysToClose`.
- **Must not:** Change any grant fact/date, urgency countdown semantics, API route, timezone policy,
  auth behavior or catalog row.
- **Acceptance criteria:**
  - [x] A grant with `applicationWindow.closes: 2026-09-08` emits
    `DTSTART;VALUE=DATE:20260908`, never `20260909`. Evidence: `test/ics.test.mjs` + exact probe.
  - [x] `/v1/calendar.ics` uses the same source close date exposed by `/v1/reminders`.
    Evidence: `test/api.test.mjs` T-030 contract test.
  - [x] Existing callers without the additive close-date field retain legacy fallback behavior.
    Evidence: targeted legacy-reminder test.
  - [x] Build and full tests pass under UTC and Pacific/Auckland; targeted API/ICS probe passes.
    Evidence: 66 pass / 0 fail / 0 todo under UTC, Europe/Stockholm and Pacific/Auckland.
  - [x] README/DATA-MODEL/ARCHITECTURE updated only for the additive reminder/calendar contract.

### T-031 — Runtime-state durability and validation

- **State:** DONE via merged PR #8 (`2dc7f37`) · **Owner:** Arena on explicit Human continuation request · **Review:** Human merge review · **Commit:** `9059150`
- **Scope:** Replace silent corruption-to-empty behavior with explicit/recoverable errors, introduce
  a versioned validated runtime shape and serialize mutations so concurrent requests/processes do
  not overwrite one another. Preserve the current file location and zero-runtime-dependency policy.
- **Acceptance evidence:**
  - [x] Malformed/partial/unsupported state throws `RuntimeStateError` and API 500; it never becomes empty state.
  - [x] Validated v1 envelope plus lazy migration of unversioned legacy state.
  - [x] Unique fsynced temps, atomic rename, validated prior-state `.bak`, explicit `recoverRuntime()` and no automatic destructive recovery.
  - [x] Whole-transaction lock preserves 20 simultaneous distinct upserts; transactional API helpers preserve overlapping PATCH fields and unique company×grant rows.
  - [x] Reads do not create the runtime directory; path/env and zero-runtime-dependency contracts unchanged.
  - [x] `test/persist.test.mjs` 9/9 repeatedly; final full suite 83/83 under UTC, Europe/Stockholm and Pacific/Auckland; installed-package/audit/security/docs gates PASS.

### T-032 — Outbound webhook security and idempotency

- **State:** DEFERRED for real deployment by HD-014 (2026-10-10); code scope is implemented in T-032b/T-044/T-057.
- **Current policy:** live dispatch remains disabled; public startup requires `block-private`. No receiver/allowlist is approved. Do not enable dispatch without a new Human decision.

### T-032b — Outbound webhook IP/metadata policy (the code half of T-032)

- **State:** DONE — **PR #17 merged** (`8378017`, 2026-09-18T03:42:51Z). Selected 2026-09-17 under
  "kör resterande utveckling"; the deployment half (switch it on, name internal hosts) stays with the
  operator/Human per D-03.
- **Why it is not T-032:** D-03 (`docs/status/decisions-required.md`) decided the *host* allowlist
  (T-041, done) and deferred IP-range blocking until the deployment model is known. This task ships
  that classifier and its enforcement as **inert code behind a default-OFF switch**, so the security
  gap is closed the moment an operator flips `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private` —
  with no behaviour change for every deployment that has not made the host decision yet.
- **Scope:** `src/engine/webhook-policy.ts` (pure `classifyAddress`, injectable-resolver
  `checkWebhookTarget`, fail-closed on DNS error), switch vocabulary in `src/capabilities.ts`
  (same flag mechanism, reported in `/health` and by `invalidCapabilityValues()`), enforcement at
  `POST /v1/webhooks` (refuse before storing) and in `fireDispatch` via a guard (refused target is
  never contacted; result carries `blocked: <reason>`). No dependency, no schema change, no live
  target in tests. The former DNS-pinning limitation was closed later by T-057; the deployment
  decision and receiver/ownership contract remain blocked.
- **Evidence:** `test/webhook-policy.test.mjs` (13 tests), 253/253 ×4 TZ, ci-local 6/6, live probes
  (policy off ⇒ 201 as before; on ⇒ metadata/loopback 400 with reason; typo ⇒ policy off + reported).

### T-033 — Complete optional catalog-block validation

- **State:** DONE via merged PR #8 (`2dc7f37`) · **Owner:** Arena on explicit Human continuation request · **Review:** Human merge review · **Commit:** `da66cbe`
- **Scope:** Validate amount/duration/window nested shapes, numeric finiteness/range ordering,
  semantic ISO dates, supported set names/country codes and URL shape without changing grant facts.
- **Acceptance evidence:**
  - [x] All A2-R6 gaps fail fast with field-specific errors; geo set names reuse `geo.ts` authority.
  - [x] 31-case `test/catalog-validation.test.mjs` covers malformed shapes, bounds, notes, dates, URLs, sets and rule operands plus valid boundaries.
  - [x] All 16 catalog rows pass unchanged; no `data/` diff.
  - [x] Build + focused 64/64 + full 114/114 under UTC, Stockholm and Auckland; installed-package, audit, cycle and docs gates pass.

### T-034 — Deterministic reports and test-command cleanup

- **State:** DONE via merged PR #8 (`2dc7f37`) · **Owner:** Arena on explicit Human continuation request · **Review:** Human merge review · **PR/commit:** #8 merged / `bb0bd7b`
- **Scope:** Thread injected `now` through strategy report generation and remove the duplicate legacy
  smoke invocation only after proving the same coverage/behavior remains.
- **Acceptance evidence:**
  - [x] Additive optional `now` reaches `generateStrategyReport`, `buildStrategy` and `orchestrate`; omitted arguments retain real-time behavior.
  - [x] Direct report/strategy, full orchestration and `/v1/strategy` + `/v1/report` fixed-time contracts are covered; repeated orchestration is deep-equal.
  - [x] `npm test` still includes `test/smoke.test.mjs` through the Node glob, but the explicit second invocation is removed: marker count 2 → 1.
  - [x] Focused strategy/API 19/19; final full suite 119/119 in UTC, Stockholm and Auckland, with exactly one smoke marker in each.
  - [x] Installed-package runtime/declaration, package-boundary, CLI, audit, cycle, docs, secret and no-data-diff gates pass.

### T-035 — Nordic second-batch source sheet + HD-015 decision pack

- **State:** DONE (merged in PR #9) · **Owner:** Arena on explicit Human "next" continuation · **Review:** Human merge review · **Branch:** `arena/01a07d4b-salesos-grants` (PR #9, docs commit).
- **Why:** T-024 encoded the HD-012 first batch; the register requires a new sourced investigation
  + Human decision before any further Nordic row. This task prepares that decision without touching
  `data/`.
- **Files:** `docs/design/d11-sources-second-batch.md`, `HUMAN-DECISIONS.md` (HD-015 OPEN),
  governance docs. No `src/**`, no `data/**`.
- **Acceptance criteria:**
  - [x] Every candidate verified against primary pages fetched 2026-09-07, with quotes, dates and
    URLs: NO IPN utlysning (aktiv/löpande, 1–16 M NOK, 12–48 months, project start
    15 Apr 2026–15 Apr 2027), BF R&D funding for SMEs/midcaps (continuous, SME/midcap definitions,
    40–60 % grant matrix), FI regional page (three parallel 2026 tracks: EAKR hakujaksot,
    Vakka-Suomi erillishaku 2.4–30.9, ReArm 15.4–31.10), Virksomhedsguiden index (DK re-scout).
  - [x] Proposed batch-2 shortlist is concrete: `no-ipn-industri-og-tjenester-2026` and
    `fi-bf-rd-smf-2026` with per-field encoding proposals and honest gaps (OR-rules, rate matrices).
  - [x] Regional FI recommendation is defer, with the region-token question stated (HD-015 Q3).
  - [x] DK verdict is fail-closed; advisory check (closes 8 Sep 2026) and defence collaboration on
    the watchlist; DTA/NIY documented as watch-only with primary-source quotes; secondary sources
    (peony.ink etc.) never proposed as `sources[]`.
  - [x] HD-015 opened in `HUMAN-DECISIONS.md` (OPEN, five questions, recommended defaults); no
    default has been acted on — no catalog row was added in this task.
  - [x] Docs-only change verified: full `npm test` **130/130** under UTC, Europe/Stockholm and
    Pacific/Auckland after the sheet; `git status` shows only docs/governance files.

### T-036 — Nordic catalog second-batch encoding (HD-015 recommended default)

- **State:** DONE (PR #11 merged 2026-09-08) · **Owner:** Arena on explicit Human continuation · **Review:** Human facts review — **approved in full** · **Branch:** `arena/01a0817e-salesos-grants`.
- **Decision gate (cleared):** HD-015 was **DECIDED 2026-09-08** — the Human approved the
  recommended default in full (Q1 yes, Q2 defer, Q3 English tokens, Q4 yes, Q5 fail-closed) after
  reviewing the prepared encoding and its per-row facts table.
- **Files:** `data/grants/no-2026.json` (+1 row), `data/grants/fi-2026.json` (+1 row),
  `data/grants/2026.json` (Eurostars `watchFor` + `sources` + `checkedOn` only),
  `test/nordic-catalog.test.mjs`, `test/match.test.mjs`, governance docs. No `src/**` changes.
- **Acceptance criteria:**
  - [x] All three primary pages re-fetched **2026-09-08** immediately before encoding; every
    encoded number traces to a quote on those pages; `checkedOn` = 2026-09-08 on all touched rows.
  - [x] `no-ipn-industri-og-tjenester-2026`: NOK 1–16 M, 12–48 months, rolling Europe/Oslo window
    opening 2026-04-15 with **no** invented `closes`, no invented `fundingRate`, soft `exists`
    partner rule carrying the OR text, and Foretaksregisteret/incentive-effect/thematic limits in
    bilingual `watchFor`.
  - [x] `fi-bf-rd-smf-2026`: no `amount`, no `fundingRate`, **no `applicationWindow`** (continuous
    call → the engine reports rolling), single soft `derived.revenueOrBalance lte 300 M€` rule in
    EUR with **no** employee hard gate (midcaps exceed 250), grant-vs-loan distinction explicit in
    both languages.
  - [x] HD-015 Q4 handled on the existing row only: Eurostars `watchFor` gains the IFD Danish caps
    (EUR 300k/partner, min 50k, EUR 500k per project, no Danish SME → no IFD funding) plus the IFD
    URL in `sources[]`. No new DK row; `geography` unchanged.
  - [x] HD-015 Q2/Q3 respected: no regional FI row. HD-015 Q5 respected: no new DK row.
  - [x] Fail-closed currency semantics re-proved: a SEK-denominated Finnish profile evaluates the
    BF EUR ceiling as `unknown`, never a bare number comparison.
  - [x] +9 tests in `test/nordic-catalog.test.mjs`; two pre-existing expectations updated honestly
    for the larger catalog (shortlist assertion now covers both approved batches; SE
    `consortiumCo` histogram 5 → 7 ineligible because the new NO/FI rows are geography-ineligible).
  - [x] `npm run build` clean; `npm test` **141/141** + smoke (22 grants) under UTC,
    Europe/Stockholm and Pacific/Auckland.

---

### T-037 — Cross-process lock steal/release race fix

- **Why:** While re-verifying the suite on 2026-09-08 (routine `fortsätt` state check), the
  T-031 test `overlapping cross-process upserts retain every distinct record` failed once
  under `TZ=Pacific/Auckland` (19 !== 20). Reproduced ~1/63 full-suite runs and root-caused:
  `withRuntimeLock`'s steal path proved the *recorded* owner dead via `kill(pid, 0)` and then
  unlinked whatever file currently sat at the lock path. If the previous owner released and a
  new owner reacquired between the proof and the unlink, the new live owner's lock was removed
  → two processes held the "lock" → lost update. A second cascade existed: any process whose
  lock had been stolen would unlink the *next* owner's lock at release.
- **Fix (src/persist.ts, zero-dependency protocol unchanged in spirit):**
  1. Steal re-verification: the dead-owner proof is bound to an exact file identity
     (dev/ino/mtime/size + recorded pid); the lock is unlinked only if the path still holds
     that identical instance. A released-and-reacquired lock is a different instance and is
     never stolen.
  2. Owner-checked release: the lock is removed at release only while it still names this
     process as owner (pid content check), so a robbed holder cannot delete a newer owner's
     lock.
  3. Post-acquire verification: after creating the lock, the holder verifies the path still
     refers to the instance it created (fstat vs stat); a mismatch is a safe retry, not a
     double hold.
  4. Deadline check moved to the top of the acquisition loop (no infinite acquire/verify
     ping-pong).
- **Tests (test/persist.test.mjs):** dead-owner lock is stolen so waiters are not blocked;
  live-owner lock is never stolen (waiter blocks, then proceeds after release); existing
  20-worker overlap test unchanged. Pre-flight additionally loops the overlap scenario far
  beyond suite cadence.
- **Residual risk (documented honestly):** without a kernel lock primitive no portable
  POSIX-file protocol can close the preemption gap between the final identity check and the
  unlink; the fix shrinks the corruption window from an easily-preempted syscall sequence to
  adjacent-syscall gaps.
- **Delivered (2026-09-08):** suite 132/132 under UTC/Stockholm/Auckland; stress 200× persist
  file + 40× full suite in the reproducing zone + 3× under full CPU load, 0 failures
  (unpatched failed ~1/63 full-suite runs). One deliberate edge change: non-ENOENT errors
  while stat-ing the lock now surface immediately instead of degrading into the 5 s
  busy-timeout (fail loudly).
- **DoD:** build + full suite green under UTC/Stockholm/Auckland; stress loops clean;
  `data/grants/` untouched; docs + PR #9 body updated in the same PR; no secrets/PII.

### T-038 — Closed application windows must not be presented as actionable

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why (evidence, reproduced on 2026-09-11):** `matchGrants(exampleSme, catalog, 'sv', 2026-09-11)`
  ranked `vinnova-test-demo-smf-2026` (window closed 2026-09-08) **third of 22** with the
  recommendation "Sök – kraven är uppfyllda. Ansökningsfönstret är stängt (stängde 2026-09-08)".
  `orchestrate().next` additionally proposed "Skriv utkast för fas 1" for an eligible phase-1
  match without checking whether the call could still be submitted. For a consultant that is a
  dead lead presented as the best next action.
- **Root cause:** `Urgency.windowOpen` is `false` both for "opens later" and for "already
  closed"; nothing in the engine distinguished them, so closed rows kept their editorial phase
  and "apply now" wording.
- **Implementation (no grant facts, no API shape change):**
  - `engine/deadlines.ts`: new `isWindowClosed(grant, now)` — `closes` passed in the window's
    IANA zone; rolling/continuous entries are never closed.
  - `engine/match.ts`: sort key becomes status → window state (open 0, upcoming 1, closed 2) →
    phase → score; `recommendation` gains closed/upcoming wording (`i18n` keys
    `rec.eligibleClosed`, `rec.conditionalClosed`, `rec.actUpcoming`), bilingual as before (R-5).
  - `agents.ts`: `suggestNext` filters closed windows out of the draft and pipeline actions.
- **Acceptance criteria:**
  - [x] A closed eligible row never contains "Sök – kraven är uppfyllda."; it says the window is
    closed (sv + en). Evidence: `test/match.test.mjs` T-038 case 1.
  - [x] An upcoming row says "Förbered ansökan"/"Prepare the application"; an open row still says
    "Sök"/"Apply". Evidence: T-038 cases 2–3.
  - [x] Within a status group no closed window precedes an open or upcoming one. Evidence:
    T-038 case 4 (`vgr-digitaliseringscheck` before `vinnova-test-demo-smf-2026`).
  - [x] `orchestrate().next` never links to a closed grant. Evidence: T-038 case 5.
  - [x] Historical ordering is unchanged while nothing is closed (NOW = 2026-09-04). Evidence:
    T-038 case 6 (regression guard).
  - [x] Build clean; `npm test` **156 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.
  - [x] No `data/grants/**` change — the expired rows themselves are a Human facts decision
    (HD-016), not something an agent may "correct".

### T-039 — Catalog freshness report (CLI + API + console)

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** the catalog is the product's core value and every row is a dated promise. Verification
  was a manual, point-in-time document (`docs/design/catalog-freshness-2026-09.md`); nothing told
  an operator when a row had gone stale or when a one-off call had expired permanently.
- **Implementation (additive only):**
  - `engine/freshness.ts`: `catalogFreshness(grants, now, staleAfterDays = 90)` and
    `ageInDays()`, both process-TZ-independent; types in `types.ts`; exported from `index.ts`.
  - `GET /v1/freshness?days=N` and `node lib/cli.js freshness [--days N]`; console Watcher view
    shows the summary banner.
  - Rows are classified `DEAD` (closed && !recurring), `CLOSED` (closed, recurring) or `STALE`
    (checkedOn older than the threshold), worst first.
- **Acceptance criteria:**
  - [x] Deterministic in `now` and identical under every process TZ. Evidence:
    `test/freshness.test.mjs` (6 cases) + four-zone full-suite run.
  - [x] No false positives: open, freshly-checked rows (incl. rolling and "opens later") are not
    reported. Evidence: T-039 case 3.
  - [x] `healthy + rows.length === grants`; summary is bilingual. Evidence: T-039 cases 1, 3, 4.
  - [x] Report-only: no `data/**` writes, no catalog facts changed. Evidence: `git status`.
  - [x] Invalid `days` (non-integer, < 1, > 3650) is a 400, not a silently empty 200 list, on
    `/v1/reminders`, `/v1/calendar.ics` and `/v1/freshness`. Evidence: `test/api.test.mjs` T-039.

### T-040 — API data integrity, observability and CRM-surface test coverage

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Findings (verified against the code):**
  1. `PUT/POST /v1/companies` accepted **any** JSON object. A mistyped figure
     (`employees: "8"`, `partnersCountries: "DK"`) was persisted and then silently degraded
     every dependent rule to `unknown` — the customer would see `needs-review` with no cause.
  2. The HTTP API emitted **nothing**: 30 `console.*` calls existed only in `cli.ts`. A 500
     (for example a corrupt runtime state file) was visible to the caller but never recorded,
     so it could not be diagnosed afterwards.
  3. `POST /v1/webhooks` accepted any string as `url` (including `file:`) and any
     `thresholdDays`, and `fireDispatch` had **no timeout** — a hung target held the request.
  4. Test coverage stopped at the read paths: `/v1/companies` mutations, the application
     lifecycle (`POST/PATCH/DELETE`), static serving and error logging had no tests.
- **Implementation:**
  - `src/profile.ts` (`validateProfileShape`): type validation for the fields the engine
    reads; unknown fields pass through; `null` means "cleared". Wired into `requireProfile`
    (inline bodies) and the company `PUT`/`POST` routes.
  - `src/api/server.ts`: `buildLogLine`/`logLine` — one JSON line on `stderr` for **5xx only**;
    `SALESOS_GRANTS_REQUEST_LOG=1` adds a line per request.
  - Webhooks: absolute `http(s)` scheme, `thresholdDays` 1–365, 5 s per-attempt timeout
    (`AbortSignal.timeout`). Host/IP policy (SSRF) deliberately stays with T-032/HD-014.
- **Acceptance criteria:**
  - [x] `employees: "8"`, `partnersCountries: "DK"` and `country: 46` are 400 with a
    field-specific message; a valid profile still round-trips. Evidence: `test/api.test.mjs`
    T-040 cases 1–2.
  - [x] One application per company × grant: second `POST` is a 200 update with the same id,
    `PATCH` to `submitted` stamps `submittedAt`, unknown company/grant are 404, `DELETE` works.
    Evidence: T-040 case 3.
  - [x] Exactly one log line for a forced 500 and **none** for a 404; the line carries level,
    status, path and message. Evidence: T-040 case 4.
  - [x] Static assets serve; `../` traversal attempts are 404. Evidence: T-040 case 5.
  - [x] Build clean; `npm test` **161 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.

### T-041 — Request correlation id and outbound webhook host allowlist

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** two gaps left after T-040. (1) Logs had no way to be tied to a customer report: a
  500 line told you *what* failed, never *which request*. (2) A webhook subscription could point
  the sidecar at any host, including internal ones, from inside the deployment network.
- **Decisions applied:** D-03 was answered by the Human with "config host allowlist" (not
  IP-range blocking, not idempotency — both stay with T-032/HD-014).
- **Implementation:**
  - `resolveRequestId(header)`: reuses a caller-supplied id only when it matches
    `^[A-Za-z0-9._-]{1,64}$`, otherwise a UUID is generated — a header can never smuggle
    control characters into a response or a log line. The id is set once per request
    (`res.setHeader`) so JSON, static files, 404s and 5xx all carry it.
  - `SALESOS_GRANTS_WEBHOOK_HOSTS` (comma-separated hostnames) → `webhookHostAllowed()`,
    enforced at subscription time. Unset keeps today's behaviour, so no existing setup breaks.
- **Acceptance criteria:**
  - [x] Every response has a well-formed `x-request-id`; a valid caller id is echoed; a
    malformed one is replaced. Evidence: `test/api.test.mjs` T-041 case 1.
  - [x] The 5xx log line starts with the correlation id, identical to the one in the response.
    Evidence: T-041 case 2.
  - [x] With the allowlist set, a disallowed host is 400 and an allowed host is 201; with it
    unset, behaviour is unchanged and scheme validation still applies. Evidence: T-041 case 3.
  - [x] Build clean; `npm test` **164 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.

### T-042 — Console empty state: create the first company profile

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** the npm/git package ships `lib`, `data/grants`, README and LICENSE only (HD-002), so
  `data/companies` is absent in a host install. `/v1/companies` then returns `[]`, the console
  keeps an empty `companyId`, and every company-scoped request fails — the user saw a bare
  error string (`offline`, or `companyId required`) instead of a next step.
- **Implementation (`web/app.js`, no API change):**
  - `body()` renders `renderOnboarding()` while `state.companies` is empty;
  - `hydrate()` stops before company-scoped calls when there is no profile;
  - the form posts `{ id, name, country, employees?, revenue? }` to `/v1/companies`, stores the
    new id and continues into the Company view; `Number()` results that are `NaN` are dropped
    before sending (a text input must not become `null` in the profile).
- **Acceptance criteria:**
  - [x] With no profile the console renders the create-profile form and no generic error.
    Evidence: `test/console-empty-state.test.mjs` case 1 (loads `web/app.js` against a DOM shim
    with fetch failing; verified that the pre-fix build does **not** satisfy the assertion).
  - [x] The form collects exactly `id`, `name`, `country` (SE default) and the optional figures.
    Evidence: case 2.
  - [x] End-to-end against a packaged-layout data dir (`SALESOS_GRANTS_DATA_DIR` with only
    `grants/`): `GET /v1/companies` → `[]`, `POST /v1/companies` → 201, `GET /v1/orchestrate`
    → 22 matches and four next actions; a non-numeric figure still 400.
  - [x] Build clean; `npm test` **166 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.

### T-043 — Read-surface tests and a health probe that can fail

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** the endpoints every client depends on were exercised only indirectly, so a shape break
  (renamed field, lost language key) reached clients; and `/health` could not see the one
  dependency the service has — the runtime state file.
- **Implementation:**
  - 6 tests in `test/api.test.mjs`: `/v1/orchestrate` (full shape at a fixed `now`), `/v1/briefing`
    in sv and en, `/v1/aid` (de minimis headroom), `/v1/compare` (only the requested ids), and the
    dispatch preview, which must stay dry.
  - `src/api/server.ts`: `/health` reports `runtimeState: ok|error`, answers **503** when the state
    cannot be read, and never exposes state contents.
- **Acceptance criteria:**
  - [x] Each read surface is asserted at the HTTP level. Evidence: `test/api.test.mjs` T-043 cases.
  - [x] A corrupt runtime state fails a health probe (503 + `runtimeState: error`) while the catalog
    count is still reported. Evidence: T-043 final case.
  - [x] Build clean; `npm test` **172 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland
    and America/New_York.

### T-044 — Webhook dispatch idempotency

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** the P2 backlog item bundled two things — duplicate payloads (no dependency) and
  DNS-resolved IP blocking (needs the HD-014 host contract, which the Human asked to keep blocked).
  This task ships the first half and leaves the second untouched.
- **Implementation:**
  - `src/engine/dispatch.ts`: `reminderKey(hookId, reminder)` = hook + grant + `closesOn` (stable
    across days; a new closing date is a new announcement). `previewDispatch` exposes `dedupKeys`
    and `alreadyDelivered`; `fireDispatch` takes `{ fetchImpl, delivered, force }` (a plain fetch
    function is still accepted, so the packaged API is unchanged) and reports `delivered`/`skipped`
    per hook. Only successful POSTs are recorded.
  - `src/persist.ts`: `dispatchLog` in runtime state (optional, so states written by older builds
    normalize to `[]`), validated per entry, pruned to the newest 2000; `listDispatchLog()`,
    `recordDispatch()`.
  - `src/api/server.ts`: the dispatch routes build the delivered set from the log; `POST` accepts
    `force`; the preview reports what a real send would skip.
- **Acceptance criteria:**
  - [x] A second dispatch posts nothing and reports the skipped keys. Evidence: `test/api.test.mjs`
    T-044 case (2nd dispatch = 0 additional posts, verified against a real local target server).
  - [x] A failed send is not recorded, so the next run retries it. Evidence: `test/dispatch.test.mjs`.
  - [x] `force: true` re-sends deliberately; a new closing date produces a new key.
  - [x] Mutation check: removing the dedup set makes the API test fail — a real guard.
  - [x] Build clean; `npm test` **183 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland
    and America/New_York.
  - [ ] DNS-resolved IP/metadata blocking — deliberately not done here (HD-014, `keep_waiting`).

---

---

### T-045 — Catalog reload without a restart

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** `createServer` loaded `data/grants/*.json` once, so any catalog correction — the thing the
  freshness report exists to trigger — needed a full restart of the sidecar.
- **Implementation:**
  - `src/catalog.ts`: `catalogSignature()` fingerprints the grant files (name + mtime + size), no
    reads, so the check is cheap enough to run per request behind a throttle.
  - `src/api/server.ts`: `refreshCatalog()` re-loads when the signature changes, at most every
    `SALESOS_GRANTS_CATALOG_REFRESH_MS` ms (default 2000, `0` pins the catalog to boot time).
    A reload that fails validation keeps the **last good catalog**, sets `catalogState: 'error'`
    and logs the reason once — an edit must never take the running service down. The bad signature
    is consumed, so removing or fixing the file clears the error on the next check.
  - `/health` reports `catalogState` alongside `runtimeState`.
- **Acceptance criteria:**
  - [x] A file added while the server runs is served on the next request; removing it rolls back.
    Evidence: `test/api.test.mjs` T-045 case 1 (temp `SALESOS_GRANTS_DATA_DIR`).
  - [x] A duplicate-id edit keeps serving 200 from the last good catalog, turns `/health` into 503
    with `catalogState: error`, and recovers when the file is removed. Evidence: case 2.
  - [x] `SALESOS_GRANTS_CATALOG_REFRESH_MS=0` restores the boot-time behaviour. Evidence: case 3.
  - [x] The signature is unchanged by an idle read and is empty for a missing catalog.
    Evidence: `test/catalog.test.mjs` T-045 case.
  - [x] Build clean; `npm test` **187 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland
    and America/New_York (5 consecutive clean runs — the throttled check has a settle delay in the
    tests, not a sleep in production code).

---

### T-046 — Request metrics for latency and volume

- **State:** DONE (2026-09-11) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a08e1b-salesos-grants`.
- **Why:** the correlation id (T-041) answers "what happened to this request" and `/health` (T-043)
  answers "can the service run"; nothing answered "is it slow, and where". The backlog asked for
  duration percentiles "only if a real performance question appears" — the `/v1/orchestrate` call
  fans out into seven agents, so the question is real enough to want an answer on hand.
- **Implementation (`src/api/metrics.ts`, no new dependency):**
  - `createMetrics()` records `routeLabel(path) → duration/status` on `res.finish`, so every exit
    path is measured, including errors and static files.
  - `routeLabel()` keeps at most two path segments (`/v1/applications/app-1` → `/v1/applications/*`),
    so a company or application id can never end up in a metric label.
  - Percentiles come from a bounded reservoir (200 samples/route) and the route map is capped at
    100 labels with an `*` overflow bucket, so a flood of unknown paths cannot grow memory.
  - `GET /v1/metrics` sits behind the same `x-api-key` rule as the rest of `/v1`. Values are
    in-process and in-memory: they reset on restart and are never written to runtime state.
- **Acceptance criteria:**
  - [x] Per-route `count`, `errorCount` (5xx only), `avgMs`, `maxMs`, `p50Ms`, `p95Ms`.
    Evidence: `test/metrics.test.mjs` and `test/api.test.mjs` T-046 case 1.
  - [x] No identifier leaks into the payload (asserted by searching the serialized snapshot for the
    company id and the application id used in the test).
  - [x] `/v1/metrics` is 401 without the key and 200 with it. Evidence: T-046 case 2.
  - [x] Bounded memory: reservoir capped at 200 samples, route map capped at 100 labels.
  - [x] Build clean; `npm test` **195 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland
    and America/New_York.

---

### T-047 — Count-noun agreement in copy

- **State:** DONE (2026-09-12) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a0930f-salesos-grants`.
- **Why (P4, customer-visible copy):** the engine emitted grammatically wrong Swedish and
  English count phrases — "om 1 dagar", "1 dagar kvar", "1 stängda engångsutlysningar",
  "1 frågor", and the English equivalents "in 1 days", "1 days left", "1 closed one-off calls",
  "1 questions". These appear in deadline notes, the spoken/written briefing, next-actions, the
  catalog-freshness summary and the console banner.
- **Implementation (no behaviour change, no grant facts):**
  - `src/i18n.ts`: `countNoun(n, singular, plural)` — singular only for exactly 1, plural
    otherwise (matches both Swedish and English).
  - `src/engine/deadlines.ts`, `src/engine/briefing.ts`, `src/agents.ts`,
    `src/engine/freshness.ts`: count phrases built through `countNoun`.
  - `web/app.js`: a local `count()` helper drives the freshness banner (the console has no TS
    build step).
- **Acceptance criteria:**
  - [x] A window opening tomorrow reads "om 1 dag"/"in 1 day", never "1 dagar"/"1 days".
    Evidence: `test/plural.test.mjs` cases 2–3.
  - [x] A window closing tomorrow reads "1 dag kvar"/"1 day left". Evidence: `test/plural.test.mjs` case 3.
  - [x] The briefing one day out reads "stänger om 1 dag"/"closes in 1 day" (spoken + bullet).
    Evidence: `test/plural.test.mjs` case 4.
  - [x] The freshness summary agrees in number against the real catalog ("1 stängd
    engångsutlysning", "1 dag"). Evidence: `test/plural.test.mjs` case 5.
  - [x] Mutation check: flipping the singular condition in `countNoun` makes all 5 new tests fail.
  - [x] Build clean; `npm test` **200 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.
  - [x] No `data/grants/**` change; no grant facts, API shapes or CLI contracts changed.

---

### T-048 — CLI help completeness, `--days` contract and subcommand smoke tests

- **State:** DONE (2026-09-12) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a0930f-salesos-grants`.
- **Why (P3):** three gaps found by comparing the CLI to the API/`--help`:
  1. `strategy` and `calendar` were fully implemented but missing from `--help` (and the header
     comment) — an operator had no way to discover them.
  2. `reminders --days abc` and `calendar --days abc` silently produced "no deadlines" / an empty
     calendar (the same defect T-040c fixed on the API routes, where `?days=abc` became a 400).
  3. Only `list` and `match` were ever exercised through the compiled `lib/cli.js`; the other
     subcommands (and the `server` boot) had no smoke coverage.
- **Implementation (additive strictness, no grant facts, no API change):**
  - `src/cli.ts`: `--help` and the header comment list all ten subcommands; a shared
    `daysFlag(flags, fallback)` validates `--days` (integer 1–3650, exit code 1 on error) on
    `reminders`, `calendar` and `freshness` — the same contract as the API routes.
  - `test/cli.test.mjs`: 12 cases spawning `node lib/cli.js` — `list`, `show` (ok + unknown id),
    `match`, `draft` (stdout + `--out`), `briefing`, `strategy`, `calendar`, `reminders`,
    `freshness`, `--days` failure paths, `help` completeness, and a live `server` boot checked
    against `/health`.
- **Acceptance criteria:**
  - [x] `--help` documents every implemented subcommand. Evidence: `test/cli.test.mjs` help case;
    mutation-checked (removing `calendar` from help fails the test).
  - [x] A non-integer `--days` exits 1 with a clear message on `reminders`/`calendar`/`freshness`.
    Evidence: `test/cli.test.mjs` failure-path case; mutation-checked (disabling validation fails
    the test).
  - [x] Every subcommand runs green as a spawned process; `server` boots and answers `/health` 200.
    Evidence: `test/cli.test.mjs` (12 cases).
  - [x] Build clean; `npm test` **212 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.
  - [x] No `data/grants/**` change; no grant facts or API shapes changed.

---

### T-049 — Dead-export cleanup

- **State:** DONE (2026-09-12) · **Owner:** Arena · **Review:** Human merge review · **Branch:** `arena/01a0930f-salesos-grants`.
- **Why (P3):** `technical-debt.md` §4 listed three exports with no reference anywhere in
  `src`, `test` or `web`: `matchGrantAll` (a `server.ts` alias of the documented `matchGrants`)
  and two `EMPTY` constants. They looked like public API without being part of the documented
  `lib/index.js` surface.
- **Implementation:**
  - `src/api/server.ts`: removed `export { matchGrants as matchGrantAll };` (`matchGrants` is
    still imported and used by the routes).
  - `src/persist.ts`: removed `export { EMPTY };` — the internal `EMPTY` that
    `emptyRuntime()` spreads stays.
  - `src/engine/outcomes.ts`: removed the unused `const EMPTY` and `export { EMPTY };`.
- **Acceptance criteria:**
  - [x] `grep -rn "matchGrantAll\|export { EMPTY }" src/` → empty; only the internal
    `persist.ts` `EMPTY` remains.
  - [x] The documented surface is unchanged: `package.json` `main`/`types` (`lib/index.js`,
    `lib/index.d.ts`) never exported these symbols.
  - [x] Build clean; `npm test` **212 pass / 0 fail** under UTC, Europe/Stockholm,
    Pacific/Auckland and America/New_York.
  - [x] No `data/grants/**` change; no grant facts or API shapes changed.

---

## 5. Permanent invariants inherited from closed work

- **Engine semantics (T-006/T-019):** no type coercion; boolean `eq` is strict; string `eq` is strict; `0` is not `false`; `[]` is an answered value; missing country/region yields `unknown`; hard geography is implicit; `unknown` overrides failing soft rules; recommendation text is built per language.
- **Data protocol:** every catalog entry has `sources[]` and `checkedOn`; all new grant facts require primary-source evidence and Human approval before data changes; private company data stays under `data/companies/private/` and is gitignored.
- **API/security (T-010):** sidecar defaults to `127.0.0.1`; `--host`/`SALESOS_GRANTS_HOST` opt in to wider binding; optional `SALESOS_GRANTS_API_KEY`; 1 MiB default body limit; CORS configurable.
- **Packaging:** git dependency with `prepare`; package files stay tight (`lib`, `data/grants`, README, LICENSE); `web/` and `docs/` are not shipped until a host packaging decision changes that.
- **Catalog scope after HD-013:** T-021 added only Vinnova Test/demo SMF 2026 and Energimyndigheten CETPartnership 2026; LIFE/I3/Klimatklivet/Innovation Fund remain research/watch only.
- **Nordic expansion after HD-012:** keep `data/grants/2026.json`, add country files later, no FX or note-only shortcuts for currencies/profile thresholds/timezones; T-029 must land before T-024 Nordic rows.
