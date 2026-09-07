# BLOCKERS.md — active blockers for `salesos-grants`

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-003 | safe autonomous merges | No branch protection on `main`; nothing prevents an unreviewed push. (A CI workflow now exists on `main` since `75ea1c2`, but it is not a *required* check and has no TZ matrix.) Integration cannot read protection settings (HTTP 403). HD-004 DECIDED (Human will enable after T-004) — remains open until T-004 lands **and** protection is switched on. 2026-09-06: T-004 matrix workflow is on `main`; remaining = a green `main` signal (blocked by BL-014) + Human marks the contexts required (HD-004). | T-004 + Human action | **OPEN** (decision made, action pending) |
| BL-011 | any merge to `main`; trust in `main` as build base; T-004 | **Unreviewed direct pushes to `main` by an unregistered actor.** After HD-009: `32acea7` (03:21Z, `Arena Agent <agent@arena.local>`, adds `scripts/deploy-sidecar.sh` + `deploy/salesos-grants.service`) and `19cbd02` (03:50Z, same identity, `.vscode/` + README). Both unsigned, not linked to any GitHub user; the only account with push rights is `GuyverX2` (admin) → the pushes run with the owner's credentials under a fabricated author name. The identity impersonates the Arena role; Arena's real commits are authored `GuyverX2 <…noreply.github.com>` and are on this branch only. **Security:** the deploy script claimed localhost-only while `cli.ts` then bound `0.0.0.0`. HD-010 says the pusher was the Human's other agent tool; T-013 reverted the deploy artefacts; the permanent safeguard is required PR/CI protection on `main`. | HD-010 answered; T-004 + Human protection verification | **OPEN — protection still not independently verifiable (API 403)** |
| BL-009 | T-005 ↔ T-006 concurrency | Both touch `src/catalog.ts` / rule types (op whitelist vs new ops). Must be sequential (T-005 first) with op names agreed up front. **Op names agreed by Arena 2026-09-05** (`countIn`, `includesAny`, named-set `values`, boolean `value` — see T-005/T-006 in TASKS.md); only the sequential-ordering part remains. | OpenClaw enforces ordering | **OPEN** (process; names resolved) |
| BL-014 | all merge-/reviewbeslut that rely on GitHub CI; HD-004 required checks | **GitHub Actions falls at job-launch level on `main` and open branches since about 2026-09-06 00:35 UTC.** Evidence: run `34066287585` on `main` (`5880653`) starts six `build-test` jobs that all fail after ~1–2 s with **zero steps**; check-run annotation says: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`. Workflow `CI` is still `active`, so the fault is repo/account/Actions-level, not `.github/workflows/ci.yml`. Integration cannot read Actions settings (`gh api .../actions/permissions` → 403). Local verification on the same tree is green: `npm run build` + `npm test` pass under `TZ=UTC`, `Europe/Stockholm`, `America/New_York`, `Asia/Tokyo`, `Australia/Sydney`. **Queue note 2026-09-07:** this blocks CI-dependent merge confidence and HD-004 completion, but does **not** stop in-order queue work when the Human explicitly says to ignore Actions/billing for next-step selection. | Human fixes Actions billing/spending-limit/settings and reruns a failed workflow in GitHub UI | **OPEN** |
| BL-015 | T-020 WP5–WP6 (nordisk katalogkodning) | **HD-012 is decided: do not encode Nordic rows until the full model exists.** The investigation track (WP0–WP4 under T-020) is done; the remaining blocker is now **T-021**. Open schema/runtime gaps: `amount.currency` lacks `DKK`/`NOK`; profile money facts are SEK-centric; deadlines assume `Europe/Stockholm`; `test/catalog.test.mjs` still treats an exact global grant count as a brittle invariant. No `data/grants/{dk,no,fi}-2026.json` until T-021 lands. NORSIS remains closed as a source (not a grant giver). | T-021 | **OPEN** |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
| BL-001 | all tasks | Governance files committed (`4ca4d10`); HD-000 accepted by Human | 2026-09-05 |
| BL-004 | T-002, T-003 | HD-003 decided: Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` | 2026-09-05 |
| BL-006 | T-008 | HD-001 decided: redact from package + synthetic fixture; real profile git-ignored | 2026-09-05 |
| BL-010 | merge of this branch; T-003; T-004 | HD-009 decided: rewrite tooling retired; branch rebased onto `75ea1c2` (no conflicts); `main` = `75ea1c2` became the build base from then on. | 2026-09-05 |
| BL-002 | T-002, T-004, any `DONE` claim | T-002 done (PR #3, Arena impl. on Human direction): `applicationWindow` = Europe/Stockholm calendar dates (`src/engine/deadlines.ts`, decision in DATA-MODEL.md); `node --test` suite green under UTC / Europe/Stockholm / Pacific/Auckland / Etc/GMT-14 / Etc/GMT+12; explicit R-10 regression test in `test/deadlines.test.mjs`. | 2026-09-05 |
| BL-007 | T-009 | HD-006 decided 2026-09-06 (delete per recommended default); script removed in T-009 | 2026-09-06 |
| BL-008 | T-010 | HD-007 decided 2026-09-06 (internal sidecar); T-010 implements 400/401/404/413, 1 MiB limit, CORS env, API key, `--host` + `127.0.0.1` default | 2026-09-06 |
| BL-012 | any merge of PR #2; board integrity | Human merged PR #2 on 2026-09-06; its consequences were triaged and tracked, then superseded by later register alignment | 2026-09-06 |
| BL-013 | product decision: `web/` in npm? | HD-002 packaging outcome 2026-09-06: `web/` stays out of the npm package (`files[]` unchanged); console remains repo/runtime-only | 2026-09-06 |
| BL-005 | T-006, T-007, T-019 | HD-005 Q6 2026-09-07: Göteborg-area exclusion **not encoded** (absent from 2026 VGR pages); customer notice in both VGR `watchFor`; revisit later | 2026-09-07 |

## Dependency sanity (verified 2026-09-07 by Arena)

- No cycles: T-001 → T-002 → {T-004, T-005} → T-006 → {T-011, T-012, T-019}; T-003 → T-004; T-005 → {T-007, T-010, T-020}; T-008, T-009 independent.
- Every `blocked_by` in `TASKS.md` maps to an `HD-` or `BL-` entry above.
- BL-011 and BL-014 remain *merge-governance* blockers. They do not prevent docs-only investigation WPs under T-020 when the Human explicitly orders queue continuation.
- BL-015 blocks **encoding** only. The source-sheet investigation under T-020 is complete; the next prerequisite is T-021, not more stopgap notes in `data/`.
