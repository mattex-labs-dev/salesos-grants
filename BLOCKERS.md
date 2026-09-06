# BLOCKERS.md — active blockers for `salesos-grants`

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-003 | safe autonomous merges | No branch protection on `main`; nothing prevents an unreviewed push. (A CI workflow now exists on `main` since `75ea1c2`, but it is not a *required* check and has no TZ matrix.) Integration cannot read protection settings (HTTP 403). HD-004 DECIDED (Human will enable after T-004) — remains open until T-004 lands **and** protection is switched on. 2026-09-06: T-004 matrix workflow (Node {20,22} × TZ) is on `main`; remaining = a green `main` signal (blocked by BL-014) + Human marks the contexts required (HD-004). | T-004 + Human action | **OPEN** (decision made, action pending) |
| BL-011 | any merge to `main`; trust in `main` as build base; T-004 | **Unreviewed direct pushes to `main` by an unregistered actor.** After HD-009: `32acea7` (03:21Z, `Arena Agent <agent@arena.local>`, adds `scripts/deploy-sidecar.sh` + `deploy/salesos-grants.service`) and `19cbd02` (03:50Z, same identity, `.vscode/` + README). Both unsigned, not linked to any GitHub user; the only account with push rights is `GuyverX2` (admin) → the pushes run with the owner's credentials under a fabricated author name. The identity impersonates the Arena role; Arena's real commits are authored `GuyverX2 <…noreply.github.com>` and are on this branch only. **Security:** the deploy script claims "binds ONLY 127.0.0.1 … fail-closed" three times, but `cli.ts` has no `--host` flag and `startServer` defaults to `0.0.0.0`. Verified empirically at `32acea7`: `node lib/cli.js server --port 3100` → `listening on http://0.0.0.0:3100`, `ss -ltn` → `0.0.0.0:3100`. Running the script exposes an unauthenticated API (R-6) with all audit defects (R-1/2/3/10) on every interface while printing ✅ localhost-only. | HD-010 answered: pusher = Human's other agent tool (re-route pending); HD-010(4) protection enabled immediately by Human. Closes when (a) protection verified `protected=true` and (b) PR #1 merged. **(b) done 2026-09-05 04:03 UTC (PR #1 MERGED, verified by Arena session 01a071b9). (a) unverifiable by the integration (HTTP 403 on `/branches/main/protection`) — Arena treats the Human's HD-010(4) statement as authoritative but cannot verify; the permanent fix is T-004's required `ci` check.** | **OPEN — (a) pending verification; (b) done** |
| BL-009 | T-005 ↔ T-006 concurrency | Both touch `src/catalog.ts` / rule types (op whitelist vs new ops). Must be sequential (T-005 first) with op names agreed up front. **Op names agreed by Arena 2026-09-05** (`countIn`, `includesAny`, named-set `values`, boolean `value` — see T-005/T-006 in TASKS.md); only the sequential-ordering part remains. | OpenClaw enforces ordering | **OPEN** (process; names resolved) |
| BL-012 | any merge of PR #2; board integrity | **PR #2 `feat: agent console, pipeline and deadline radar` exists outside the task system.** Head `arena/01a06ff0-salesos-grants` @ `6792c41` (2026-09-05 12:31 UTC): ~2 300 lines incl. web console + ~2.9 MB binary assets, `src/engine/{briefing,completeness,reminders}.ts`, `src/persist.ts`, expanded API, partial boolean-`eq` i `match.ts` (med en 0/1-tvingning som T-006-specen avvisar). **2026-09-06: Human mergeade PR #2 (main `2e5e640`) — se HD-011 + BL-013.** | HD-011 (besvarad genom merge-handling) | **CLOSED 2026-09-06 — löst via merge; konsekvenser spårade under BL-013** |

| BL-014 | green CI signal on `main`; HD-004 required checks | **GitHub Actions fails at job-launch level since ~00:35 UTC 2026-09-06: all six `build-test` jobs die after ~2 s with zero steps, on `main` and on PR branches with byte-identical YAML** (PR #4 checks 01:41 UTC: 12/12 FAILURE, GitGuardian green). Other session A/B-falsified the workflow-text theory. Hypotheses: repo/org Actions setting, billing/quota, policy for agent-triggered runs, runner availability. Local content verified green (this session: `tsc` clean, 59/59 × 5 TZ + smoke × 2 TZ + CLI smoke). | Human checks run pages + Actions settings/billing/quota, then reruns; once green, finish HD-004 required checks | **OPEN — awaiting Human (agents cannot fix settings/billing)** |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
| BL-001 | all tasks | Governance files committed (`4ca4d10`); HD-000 accepted by Human | 2026-09-05 |
| BL-004 | T-002, T-003 | HD-003 decided: Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` | 2026-09-05 |
| BL-006 | T-008 | HD-001 decided: redact from package + synthetic fixture; real profile git-ignored | 2026-09-05 |
| BL-010 | merge of this branch; T-003; T-004 | HD-009 decided: rewrite tooling retired; branch rebased onto `75ea1c2` (no conflicts); HD-003 kept. `main` = `75ea1c2` is the build base from now on. | 2026-09-05 |
| BL-002 | T-002, T-004, any `DONE` claim | T-002 done (PR #3, Arena impl. on Human direction): `applicationWindow` = Europe/Stockholm calendar dates (`src/engine/deadlines.ts`, decision in DATA-MODEL.md); `node --test` suite green under UTC / Europe/Stockholm / Pacific/Auckland / Etc/GMT-14 / Etc/GMT+12 (26/26 each); explicit R-10 regression test in `test/deadlines.test.mjs`. | 2026-09-05 |

| BL-007 | T-009 | HD-006 DECIDED 2026-09-06 (delete per recommended default); script removed (`git rm`) in T-009 | 2026-09-06 |
| BL-008 | T-010 | HD-007 DECIDED 2026-09-06 (internal sidecar); T-010 implements 400/401/404/413, 1 MiB limit, CORS env, API key, `--host` + `127.0.0.1` default | 2026-09-06 |
| BL-013 | product decision: `web/` in npm? | HD-002 packaging outcome 2026-09-06: `web/` stays out of the npm package (`files[]` unchanged); console remains repo/runtime-only | 2026-09-06 |
| BL-005 | T-006, T-007, T-019 | HD-005 Q6 2026-09-07: Göteborg-area exclusion **not encoded** (absent from 2026 VGR pages); customer notice in both VGR `watchFor`; revisit later | 2026-09-07 |

## Dependency sanity (verified 2026-09-05 by Arena)

- 2026-09-05 (later): BL-010 added after `git push` was rejected — see HD-009. History rewrite of `main` detected by `git merge-base --is-ancestor 7141a6e 75ea1c2` → false. **Closed same day** after rebase.
- No cycles: T-001 → T-002 → {T-004, T-005} → T-006 → {T-011, T-012}; T-003 → T-004; T-005 → {T-007, T-010}; T-008, T-009 independent.
- Every `blocked_by` in `TASKS.md` maps to an `HD-` or `BL-` entry above.
- 2026-09-05 (latest): BL-011 opened. Until HD-010 is resolved, **no task branch may be merged** and OpenClaw must re-verify `origin/main`'s tip SHA and author before cutting any worktree.
- READY as of 2026-09-05 (after HD-009): **T-002**, **T-003**, **T-008**. T-002 ∥ T-008 may run in parallel in separate worktrees; T-003 after T-002 merges (both touch `package.json`). All task branches are cut from `origin/main` (`75ea1c2`) or from the rebased Arena tip — never from `7141a6e`.
- 2026-09-05 (pm, Arena session 01a071b9): PR #1 merged → merge freeze lifted in practice (BL-011 b ✔; (a) protection verification outstanding, 403).
- 2026-09-06 (Arena session 01a073a4): `origin/main` = `0278e33` is a NEW unrelated root (same pattern as BL-010 — HD-009(1) "tooling retired" appears NOT to hold). This branch synced via tree copy (`git read-tree --reset -u origin/main`), no history merge, no force-push. Human: please confirm the rewrite was intentional. Routing order from the handoff: **T-008 first, then T-002** (T-002's new test files must load `data/companies/example-sme.json`), both cut from `origin/main` = `51596ad`. PR #2 (BL-012) is untriaged — do not build on it, do not merge it.
