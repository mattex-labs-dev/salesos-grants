# BLOCKERS.md — active blockers for `salesos-grants`

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-002 | T-002, T-004, any `DONE` claim | Test suite is timezone-dependent: `TZ=Pacific/Auckland node test/smoke.test.mjs` fails at line 80 (actual 7, expected 8). An agent in a UTC+12/+13 sandbox sees red at baseline. (R-10 / P-7) | T-002 | **OPEN** |
| BL-003 | safe autonomous merges | No branch protection on `main`; nothing prevents an unreviewed push. (A CI workflow now exists on `main` since `75ea1c2`, but it is not a *required* check and has no TZ matrix.) Integration cannot read protection settings (HTTP 403). HD-004 DECIDED (Human will enable after T-004) — remains open until T-004 lands **and** protection is switched on. | T-004 + Human action | **OPEN** (decision made, action pending) |
| BL-005 | T-006, T-007 | Domain facts not verified: real semantics of Interreg ÖKS partner rule, Eurostars consortium rule, Horizon consortium minimum, Vinnova "< 10 vs ≤ 10 employees", VGR affärsutvecklingscheck window, Eurostars call 11 deadline. Agents must not invent these. (R-3, R-7, D-1, D-2) | HD-005 | **OPEN** |
| BL-007 | T-009 | Deleting `scripts/publish-github.sh` is destructive. (B-3) | HD-006 | **OPEN** |
| BL-008 | T-010 | Deployment model unknown (sidecar behind proxy vs public), so CORS/auth policy cannot be chosen. Host repo `GuyverX2/salesos` does not exist. (R-6, D-4) | HD-007 | **OPEN** |
| BL-009 | T-005 ↔ T-006 concurrency | Both touch `src/catalog.ts` / rule types (op whitelist vs new ops). Must be sequential (T-005 first) with op names agreed up front. | OpenClaw enforces ordering; Arena confirms op names when T-005 is claimed | **OPEN** (process) |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
| BL-001 | all tasks | Governance files committed (`4ca4d10`); HD-000 accepted by Human | 2026-09-05 |
| BL-004 | T-002, T-003 | HD-003 decided: Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` | 2026-09-05 |
| BL-006 | T-008 | HD-001 decided: redact from package + synthetic fixture; real profile git-ignored | 2026-09-05 |
| BL-010 | merge of this branch; T-003; T-004 | HD-009 decided: rewrite tooling retired; branch rebased onto `75ea1c2` (no conflicts); HD-003 kept. `main` = `75ea1c2` is the build base from now on. | 2026-09-05 |

## Dependency sanity (verified 2026-09-05 by Arena)

- 2026-09-05 (later): BL-010 added after `git push` was rejected — see HD-009. History rewrite of `main` detected by `git merge-base --is-ancestor 7141a6e 75ea1c2` → false. **Closed same day** after rebase.
- No cycles: T-001 → T-002 → {T-004, T-005} → T-006 → {T-011, T-012}; T-003 → T-004; T-005 → {T-007, T-010}; T-008, T-009 independent.
- Every `blocked_by` in `TASKS.md` maps to an `HD-` or `BL-` entry above.
- READY as of 2026-09-05 (after HD-009): **T-002**, **T-003**, **T-008**. T-002 ∥ T-008 may run in parallel in separate worktrees; T-003 after T-002 merges (both touch `package.json`). All task branches are cut from `origin/main` (`75ea1c2`) or from the rebased Arena tip — never from `7141a6e`.
