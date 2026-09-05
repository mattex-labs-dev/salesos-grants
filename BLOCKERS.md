# BLOCKERS.md — active blockers for `salesos-grants`

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-002 | T-002, T-004, any `DONE` claim | Test suite is timezone-dependent: `TZ=Pacific/Auckland node test/smoke.test.mjs` fails at line 80 (actual 7, expected 8). An agent in a UTC+12/+13 sandbox sees red at baseline. (R-10 / P-7) | T-002 | **OPEN** |
| BL-003 | safe autonomous merges | No branch protection / no CI on `main`; nothing prevents an unreviewed push. Integration cannot read protection settings (HTTP 403). HD-004 DECIDED (Human will enable after T-004) — remains open until T-004 lands **and** protection is switched on. | T-004 + Human action | **OPEN** (decision made, action pending) |
| BL-005 | T-006, T-007 | Domain facts not verified: real semantics of Interreg ÖKS partner rule, Eurostars consortium rule, Horizon consortium minimum, Vinnova "< 10 vs ≤ 10 employees", VGR affärsutvecklingscheck window, Eurostars call 11 deadline. Agents must not invent these. (R-3, R-7, D-1, D-2) | HD-005 | **OPEN** |
| BL-007 | T-009 | Deleting `scripts/publish-github.sh` is destructive. (B-3) | HD-006 | **OPEN** |
| BL-008 | T-010 | Deployment model unknown (sidecar behind proxy vs public), so CORS/auth policy cannot be chosen. Host repo `GuyverX2/salesos` does not exist. (R-6, D-4) | HD-007 | **OPEN** |
| BL-010 | merge of this branch; T-003; T-004 | **`main` was rewritten after this branch was cut.** `origin/main` is now `75ea1c2`, a *root* commit (no parent) whose tree = `7141a6e` + `.github/workflows/ci.yml` (Node 18/20 matrix) + `fileURLToPath` in the smoke test, authored `SalesOS <dev@salesos.local>` 2026-09-04T22:10Z (a prior push `f0a3eca` failed CI and was then replaced). `7141a6e` is no longer an ancestor of `main`. Consequences: (1) this branch does not fast-forward onto `main` — Human must decide rebase-onto-root vs merge (HD-009); (2) a CI workflow now exists, pinned to Node 18 — conflicts with HD-003 (`>= 20.11`); T-004 becomes "amend" not "create"; (3) force-pushes to `main` are happening outside the agent process, which is exactly what HD-004 is meant to stop. | HD-009 (Human) | **OPEN** |
| BL-009 | T-005 ↔ T-006 concurrency | Both touch `src/catalog.ts` / rule types (op whitelist vs new ops). Must be sequential (T-005 first) with op names agreed up front. | OpenClaw enforces ordering; Arena confirms op names when T-005 is claimed | **OPEN** (process) |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
| BL-001 | all tasks | Governance files committed (`4ca4d10`); HD-000 accepted by Human | 2026-09-05 |
| BL-004 | T-002, T-003 | HD-003 decided: Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` | 2026-09-05 |
| BL-006 | T-008 | HD-001 decided: redact from package + synthetic fixture; real profile git-ignored | 2026-09-05 |

## Dependency sanity (verified 2026-09-05 by Arena)

- 2026-09-05 (later): BL-010 added after `git push` was rejected — see HD-009. History rewrite of `main` detected by `git merge-base --is-ancestor 7141a6e 75ea1c2` → false.
- No cycles: T-001 → T-002 → {T-004, T-005} → T-006 → {T-011, T-012}; T-003 → T-004; T-005 → {T-007, T-010}; T-008, T-009 independent.
- Every `blocked_by` in `TASKS.md` maps to an `HD-` or `BL-` entry above.
- READY as of 2026-09-05: **T-002**, **T-003**, **T-008** (disjoint file sets → may run in parallel in separate worktrees; T-002 and T-003 both touch `package.json` — OpenClaw sequences the merge, T-002 first).
