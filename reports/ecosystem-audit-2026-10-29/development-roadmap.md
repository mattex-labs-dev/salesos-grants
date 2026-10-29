# DEVELOPMENT ROADMAP — `salesos-grants`, verified baseline → production

**Baseline (verified 2026-10-29, `5fa6d1f`):** code complete and green; tests 348/348; coverage above gates; CI 6/6 green on a self-hosted runner; **recovery, alerting, container and deployment unproven**.

Effort is expressed in engineering days (ED) as ranges. No calendar dates are invented — the master prompt requires effort ranges, and delivery dates depend on who is available.

Legend: `∥` = can run in parallel with its neighbours · `→` = strictly after.

---

## M0 — Establish verified baseline *(in progress: largely complete)*

**Prerequisites:** repository read access.

| Task | State | Evidence |
|---|---|---|
| Inventory what is actually reachable | **DONE** | 1 of 14 repos readable; 12 × 403; 2 × 404 |
| Verify `main` build/test/lint/type/audit/coverage locally | **DONE** | 348/348, 95.27/85.35/93.73 |
| Verify CI actually runs | **DONE** | 54 runs; latest 6/6 green, runner `grants-zbook-isolated-02` |
| Classify branches for unique work | **DONE** | 14/15 branches carry 0 unique files |
| Audit all PRs and issues | **DONE** | 1 open draft PR (#12), 3 open issues |
| Refresh stale registers | **TODO** `G-T01` | BL-014 runner condition met but register says "pending" |

**Acceptance:** every claim in `MASTER-STATUS.md` traceable to a command/observation in `EVIDENCE-INDEX.md`.
**Effort:** 0.5 ED remaining (register refresh).
**Release decision:** none — this milestone produces trust, not a release.

---

## M1 — Eliminate critical blockers *(the only milestone on the critical path)*

**Prerequisites:** M0; human approval to operate on HEL1; admin identity for repo settings.

| # | Task | P | ED | Depends on |
|---|---|---|---|---|
| `G-T04` | Repair off-host backup enumeration in a source-controlled, tested helper; fail closed on malformed/missing source SHA | P0 | 1–1.5 | — |
| `G-T05` | Adopt `runtime-snapshot.cjs` as the archive format for the scheduled path; reject directory-only/empty archives unless `--allow-empty` | P0 | 0.5–1 | G-T04 |
| `G-T06` | Prove **populated synthetic** snapshot → verify → restore with identical record counts; add a repeatable drill script | P0 | 1–1.5 | G-T05 |
| `G-T07` | Backup alerting: success/failure event, missing-run detection, archive-size/freshness assertion | P0 | 1–2 | G-T05 |
| `G-T10` | Snapshot key escrow (two-custodian, offline) + rotation runbook + restore-from-escrow test | P0 | 1 | G-T06 |
| `G-T08` | CI: `docker build`, image smoke, `compose config`, immutable digest; document rollback | P1 | 1.5–2.5 | — ∥ |
| `G-T03` | Admin: verify runner isolation; make six `build-test` contexts **required**; require up-to-date branches; block direct pushes | P1 | 0.5 | privileged identity |
| `G-T09` | HEL1 public host: DNS, TLS + renewal, proxy header hygiene, backend unreachable from internet, cutover smoke | P1 | 1–2 | G-T08 |
| `G-T02` | Ensure the *observed* incident facts land in the register (issue #6 stays open until fixed) | P1 | 0.1 | — |

**Parallel workstreams:** `A` = recovery (G-T04→05→06→10, strictly sequential) · `B` = delivery (G-T08→09) · `C` = governance (G-T03, G-T01).
**Critical path:** G-T04 → G-T05 → G-T06 → G-T10 → production approval. **Nothing else gates GO.**
**Effort:** 6.5–11 ED total; critical path alone ≈ 3.5–5 ED.
**Acceptance:** all six NO-GO blockers B1–B6 in `release-readiness-matrix.md` close with evidence.
**Release decision:** GO for restricted production **only if** B1–B6 each have a dated artifact.

---

## M2 — Complete product functionality *(not required for GO)*

| # | Task | P | ED | Notes |
|---|---|---|---|---|
| `G-T11` | Finish PR #12 official-sources importer: verify source URLs + eligibility against authority pages with dated `checkedOn`; explicit read-only boundary test; decide staging persistence | P2 | 2–4 | Human fact-verification is the long pole; **must not** auto-write the catalog |
| `G-T12` | Release management: changelog, semver tag, image digest in `docs/STATUS.md` at deploy | P2 | 0.5 | Enables rollback discipline |
| `G-T13` | Harvest and retire `docs/PRODUCTION-TODO.md`; delete 14 zero-content branches with archive tags | P2 | 0.5 | Reduces agent confusion |
| `G-T14` | Nordic catalog second batch (DK/NO/FI additional rows) | P2 | 2–3 | Requires a fresh sourced sheet + human facts review (HD-012 rule) |
| `G-T15` | Freshness automation: scheduled catalog freshness report via `/v1/freshness` | P3 | 1 | Already partially present |

**Effort:** 6–9 ED. **Can all run in parallel with M1** except G-T11's fact verification, which needs human availability.

---

## M3 — Integration verification

| # | Task | P | ED |
|---|---|---|---|
| `G-T16` | End-to-end test of the SalesOS-owned proxy against a Grants sidecar: contract digest match, auth, match/draft parity with `POST /v1/match` | P2 | 1.5–2.5 |
| `X-01` | **Cross-repo, BLOCKED here:** audit `salesos` PR #72 / #126 / #87 / #94 / #97 / #103 per the master prompt's PR #72 rule | P0 (ecosystem) | unknown |
| `X-02` | Decide whether SSO/per-user identity is required for any Grants deployment (would supersede HD-014) | — | 0.5 (decision) |

**Prerequisite for G-T16:** `salesos` repository access.
**Effort in this repo:** 1.5–2.5 ED.

---

## M4 — Release candidate

| Task | ED | Acceptance |
|---|---|---|
| Reproducible build: fixed toolchain, `npm ci`, image digest pinned | 0.5 | Same digest from two clean builds |
| Changelog + version bump + tag | 0.3 | Tag exists; `package.json` version matches |
| Staging validation on HEL1 with synthetic data | 1 | M1 acceptance repeated in staging |
| Rollback rehearsal | 0.5 | Previous digest redeployed, health verified, documented |

**Effort:** 2–2.5 ED. **Release decision:** GO for production rollout.

---

## M5 — Production rollout

| Step | ED | Notes |
|---|---|---|
| Controlled deploy of pinned digest | 0.2 | Human executes; agent observes |
| Smoke: `/health`, `/health/ready`, `/v1/contract`, console, 401/200 matrix | 0.2 | Record outputs as evidence |
| Monitoring confirmation (logs, metrics, alerts green for 24 h) | 1 (elapsed) | Backup alert must fire correctly on a *deliberate* failure test |
| Enable `runtimeWrites` **only after** M1 acceptance + scoped approval | 0.2 | This is the line: writes before recovery = data-loss exposure |
| Rollback readiness | — | Digest + runbook on hand |

**Release decision:** production GO recorded in `docs/STATUS.md` with digests, run ids and drill artifacts.

---

## M6 — Post-release

| Task | P | ED |
|---|---|---|
| Alert tuning, SLO definition | P3 | 1 |
| Performance/load test of `/v1/match` and `/v1/orchestrate` | P3 | 1 |
| Debt: silent dispatch-log truncation (D12), webhook allowlist default (D13) | P3 | 1 |
| Optional: response schemas generated from `types.ts` (known C-1 extension) | P3 | 1.5 |

**Effort:** 4.5 ED.

---

## Total

| Scope | Effort |
|---|---|
| **To production GO (M0 remainder + M1 + M4)** | **9–13.5 ED** |
| To production rollout complete (M5) | +1.5 ED |
| Recommended M2/M3 in parallel | +7.5–11.5 ED |
| Full M6 backlog | +4.5 ED |
| **Ecosystem-wide (13 unassessed repositories)** | **unknown — BLOCKED, cannot be estimated** |

## Parallelisation summary

```
Week-equivalent 1:  [G-T04 → G-T05]      ∥ [G-T08] ∥ [G-T03] ∥ [G-T01]
Week-equivalent 2:  [G-T06 → G-T10]      ∥ [G-T09] ∥ [G-T11 facts] ∥ [G-T13]
Week-equivalent 3:  [M4 RC]              ∥ [G-T12] ∥ [G-T16 if access]
Week-equivalent 4:  [M5 rollout]
```

**Must finish first (hard serial chain):** `G-T04 → G-T05 → G-T06 → G-T10`.
**Never parallelise:** two writing agents on the same branch; any HEL1 change concurrent with another HEL1 change; writes-enable concurrent with recovery work.
