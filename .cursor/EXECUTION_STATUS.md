# EXECUTION_STATUS — active session scratchpad

_Overwritten by the active implementation owner. Canonical history lives in
`docs/STATUS.md` and `TASKS.md`._

## Session

| Field | Value |
|---|---|
| Date | 2026-09-07 |
| Agent | Arena.ai Agent Mode (explicit Human audit-and-continuation request) |
| Branch | `arena/01a07be0-salesos-grants` |
| Base SHA | `a84cd6edd47661f65cd9b207a1659ec7039988db` (`main` / `origin/main`) |
| Current HEAD | `83e5915` — T-030 implementation; governance transition not committed yet |
| Active task | T-029 — Nordic full-model prerequisites (P1) |

## Completed

- Full read-only repository audit and baseline; immutable Audit #2 in
  `docs/ai-development/audits/2026-09-07-arena-audit-02.md`.
- Post-PR4 canonical status/docs reconciliation: commit `78cae31`, pushed.
- T-030 P0 exact ICS dates: commit `83e5915`, pushed.
  - Additive `DeadlineReminder.closesOn` from catalog authority.
  - ICS uses exact source date; legacy no-field callers retain fallback.
  - Exact probe: Test/demo 20260908, Eurostars 20260910, Interreg 20260911.

## In progress

T-029 design/implementation:

1. one shared `Currency` vocabulary adding DKK/NOK;
2. additive local profile financial block while legacy SEK fields remain stable;
3. currency-tagged monetary rules that return `unknown` on mismatch/missing compatible data;
4. optional IANA timezone on `applicationWindow`, Stockholm default unchanged;
5. replace brittle exact global grant-count lock;
6. tests and README/DATA-MODEL/ARCHITECTURE updates;
7. **no** Nordic catalog rows.

## Remaining

1. Implement and target-test T-029.
2. Full build/test matrix + package/backward-compat probes.
3. Review diff; update task evidence/status; commit/push.
4. Re-evaluate T-031 runtime durability versus other findings.

## Verification

- Baseline before changes: 62/62 under UTC, Europe/Stockholm, Pacific/Auckland.
- T-030 after changes: build PASS; focused API/ICS 17/17; full suite **66/66** under
  UTC, Europe/Stockholm and Pacific/Auckland; smoke green in each.
- `npm audit`: 0 vulnerabilities; secret-pattern gate PASS.
- GitHub Actions remains zero-step blocked (BL-014), not a local-content failure.

## Known blockers / decisions

- T-029: no blocker; HD-012 and T-023 are complete.
- T-024: BL-015 until T-029 is DONE/reviewed.
- HD-014: host/CRM/live dispatch.
- BL-014/BL-003: GitHub admin/Actions.

## Modified areas at checkpoint

- Governance only: `TASKS.md`, `docs/STATUS.md`, this scratch file.
- Product tree is clean after `83e5915`.

## Next exact action

Commit/push the T-030→REVIEW / T-029→IN_PROGRESS governance transition, then implement the
currency/profile rule semantics in `src/types.ts`, `src/catalog.ts` and `src/engine/match.ts`
before the independent timezone refactor in `src/engine/deadlines.ts`.
