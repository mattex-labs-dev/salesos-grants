# PULL-REQUEST AUDIT — `salesos-grants`

**Evidence source:** `gh pr list --state all`, `gh pr view <n>`, `gh run list`. Retrieved 2026-10-29 for `mattex-labs-dev/salesos-grants`.

## 0. Important correction to the master prompt's PR list

The master prompt lists PRs **#72, #126, #87, #94, #97, #103** as known SalesOS workstreams (IMAP failover, stale-writer isolation, PostgreSQL authority, UI/CI, frontend/SSO, local CI).

**None of these numbers exist in `salesos-grants`.** This repository's highest PR number is **#12**. Those PRs belong to `mattex-labs-dev/salesos` (or another SalesOS repository), which returns **HTTP 403** to this session's credentials.

Consequently:
- `salesos` PR #72 (IMAP failover / stale-writer / DB authority / rollback), #126 (PostgreSQL/IMAP security), #87, #94, #97, #103 are **NOT ASSESSED**. No statement in this report may be read as clearing or condemning them.
- The master prompt's special PR #72 requirement (**do not infer production safety from isolated PostgreSQL tests; require durable stale-writer protection, real failover, authorization boundaries, migrations, production-equivalent roles, rollback, independent review; production readiness NO-GO until every gate has evidence**) is recorded verbatim in `RISKS-AND-BLOCKERS.md` and `MASTER-BACKLOG.md` as an **open cross-repo gate `X-01`**, status **NO-GO / NOT ASSESSED**, to be executed by an agent holding `salesos` access.
- This repository has no PostgreSQL and no IMAP at all, so no local analogue of those gates exists beyond the JSON-runtime stale-lock mechanism (which *is* tested — see `technical-audit.md` §3).

## 1. Complete PR ledger (verified)

| # | Title | State | Head branch | Created | Merged | Verdict |
|---|---|---|---|---|---|---|
| 12 | WIP: Vinnova official-source staging importer | **OPEN (draft)** | `feat/official-grants-sources` | 2026-10-28 | — | **Keep as draft.** All 12 checks SUCCESS. Author's own gate list is unmet. |
| 11 | grants-openapi-license-sync | MERGED | `fix/grants-openapi-license-20261027` | 2026-10-27 | 2026-10-27T18:29Z | Merged **while CI was failing** (see §3). |
| 10 | docs(ip): MatteX proprietary licence policy | MERGED | `docs/ip-rights-owner-20261025` | 2026-10-25 | 2026-10-25T16:21Z | Merged; CI runs were `cancelled`. |
| 9 | feat(grants): common-platform return from standalone agent console | MERGED | `feat/shared-platform-navigation-20261025` | 2026-10-25 | 2026-10-28T00:51Z | Green (runs 40147008182, 40146684357). |
| 7 | fix(grants): prevent false-green empty runtime backup audit | MERGED | `fix/grants-offhost-archive-audit-20261023` | 2026-10-23 | 2026-10-23T11:34Z | Green content; CI `cancelled`. |
| 5 | fix(grants): atomic no-clobber publication of encrypted runtime snapshots | MERGED | `fix/grants-atomic-snapshot-20261022` | 2026-10-22 | 2026-10-22T16:34Z | Directly addresses issue #6 direction. |
| 4 | security(grants): authenticated encrypted offline runtime snapshot recovery | MERGED | `fix/grants-runtime-restore-gate-20261022` | 2026-10-22 | 2026-10-22T15:52Z | The AES-256-GCM snapshot primitive. |
| 2 | Harden standalone Grants without losing G3 or optional SalesOS integration | MERGED | `fix/grants-standalone-optional-salesos-20261021` | 2026-10-21 | 2026-10-21T14:56Z | Established standalone + optional-module boundary. |
| 1 | Harden standalone service and self-hosted CI | MERGED | `arena/1b208969-salesos-grants` | 2026-10-11 | 2026-10-21T14:56Z | Baseline hardening. |

PR #3 and #6 **do not exist as PRs**; those numbers are *issues* (open — see §4).

## 2. PR #12 — detailed assessment (the only live PR)

**Scope:** 7 files, +139 / −0. New files: `scripts/fetch-official-sources.mjs`, `scripts/normalize-vinnova.mjs`, `scripts/summarize-vinnova.mjs`, `test/official-vinnova.test.mjs`, `docs/OFFICIAL-SOURCES-MVP.md`, `docs/OFFICIAL-SOURCES-RELEASE-GATES.md`.

**CI:** all 12 check runs SUCCESS (6 jobs × push + pull_request events, run `40798658162` and `40798653192`), runner `grants-zbook-isolated-02`, 2026-10-29.

**Author's own declaration (verbatim from the PR body):** *"NOT READY FOR PRODUCTION: no live sync, no EU adapter, no independently verified eligibility/source URLs, no deployment/rollback verification. Do not merge or deploy until these gates are met."*

**Independent assessment:** the declaration is accurate and unusually honest. Grants catalog facts are the commercial core of the product; shipping an importer whose extracted eligibility rules and source URLs have not been verified against the funding bodies' actual pages would create **wrong-eligibility advice**, which is a product-integrity risk, not just a code risk.

**Blockers to leaving draft:**
1. Source URL and eligibility verification against official Vinnova/authority pages by a human or a verifying agent, with dated `checkedOn` evidence in the catalog rows.
2. Decision on whether staged output may ever auto-promote into `data/grants/*.json` (it must not without the existing schema validator + freshness gate).
3. Explicit "this is a read-only tool, not a catalog writer" boundary test, so a future change cannot quietly turn it into one.
4. Decide persistence of the 17 normalized candidate rounds (staging file in or out of Git).

**Recommended next action:** keep draft; do not merge in the M0/M1 window. Assign as an M2 task behind `G-T11`.

## 3. Process defect found — PR #11 merged on failing CI

Timeline (all VERIFIED from `gh run list`):

```
18:27:50Z  push        fix/grants-openapi-license-20261027  → failure (40560206393)
18:28:03Z  pull_request  same branch                          → failure (40560237286)
18:29:58Z  PR #11 merged
18:30:01Z  push        main                                   → failure (40560540456)
18:54:35Z  workflow_dispatch on main                          → success (40564314240)
```

A PR was merged **91 seconds after its CI failed**, and `main` was then red until a manual re-dispatch passed 24 minutes later. Whether the failure was flaky or real is irrelevant to the process finding: **there is no enforced required-check gate** (see BL-003; branch protection is unverifiable at 403).

This is the strongest local argument that `G-T03` (required checks) is not bureaucratic hygiene but a demonstrated, exploited hole.

## 4. Issue assessment

| # | Title | State | Assessment |
|---|---|---|---|
| 3 | Backup/restore gate for populated standalone Grants runtime before enabling writes | OPEN | **Valid, correctly scoped, still open.** The gate it demands (populated synthetic restore proof, encryption/retention/off-host, scoped approval) is exactly the remaining P0. It correctly refuses to claim data loss. Keep open until a populated restore drill exists. |
| 6 | Backup incident: MATTEX daily off-host timer fails; HEL1 runtime archives are empty | OPEN | **Valid P0 incident, still open.** The timer failure and the 118-byte directory-only archives are documented. Source fix landed (PRs #4/#5/#7) but the **operated** control is not fixed. Keep open until the timer is repaired, alerting exists and a populated restore is proven. |
| 8 | CI infrastructure: no registered self-hosted runner for Grants matrix | OPEN | **Substantially resolved in fact, formally open on evidence.** The claim "`total_count=0`; 6 jobs queued with no runner names" was true on 2026-10-23. Since 2026-10-24/25 and certainly by 2026-10-29, six jobs dispatch to **`grants-zbook-isolated-02`** and pass. Gates 3–4 of the issue (jobs dispatch/run/complete; compare green hosted matrix to local matrix) are **met**. Gates 1–2 (dedicated isolated identity, pinned runner version, least-privilege FS, cleanup, resource limits, no shared cross-repo credentials) remain **UNVERIFIED** because the runner inventory API is 403. Recommend: narrow the issue to the isolation-verification remainder rather than closing it. |

## 5. Merge recommendations

| Action | PR / branch | Rationale |
|---|---|---|
| **Merge** | none in this window | Nothing needs merging; `main` is current and green. |
| **Keep draft, do not merge** | PR #12 | Author's gates unmet; product-fact integrity risk. |
| **No action (already merged)** | #1, #2, #4, #5, #7, #9, #10, #11 | Verified merged. |
| **Do not re-open / do not merge** | `arena/grants-completion` | 1 commit, "Initial: SalesOS Grants repo snapshot", **0 files unique vs `main`** — a pre-reset snapshot; merging would risk history damage (cf. closed BL-017). |
| **Archive then delete** | 6 × `arena/01a0…`, `arena/1b208969`, `codex/G3-…`, `docs/ip-rights-owner-…`, `fix/grants-*` (5) | All carry **0 unique files** vs `main` (verified by `git diff --name-status origin/main origin/<b> --diff-filter=A`). Merged via squash, so ancestry says "unmerged" — that is an artifact, not unmerged work. |
| **Harvest then delete** | `arena/01a0f67b-salesos-grants` | Carries exactly one unique file, `docs/PRODUCTION-TODO.md` (Swedish production checklist, 2026-10-02). Its content is still useful; its BL-014 section is now stale. Harvest into `reports/` or `docs/status/`, then delete the branch. |

**Safety rule for every deletion:** re-run the unique-file check at deletion time; require `unique_added_files=0` (or harvested), `git merge-base --is-ancestor` NOT required (squash merges make it unusable here), and one human-visible confirmation. No force-push, no history rewrite, no rebase onto `main`.
