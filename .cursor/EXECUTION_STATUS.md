# EXECUTION_STATUS — active session scratchpad

_Overwritten by the active implementation owner. Canonical history lives in
`docs/STATUS.md` and `TASKS.md`._

## Session

| Field | Value |
|---|---|
| Date | 2026-09-11 |
| Agent | Arena.ai Agent Mode (repository review, documentation reconciliation, production optimization) |
| Branch | `arena/01a08e1b-salesos-grants` (fixed session branch) |
| Base SHA | `18facc2` (`main` / `origin/main`, merge of PR #11) |
| Active tasks | **T-038** (DONE) · **T-039** (DONE) · **T-040** (DONE) |
| Working tree at start | clean; another session's **PR #12** left untouched |

## Completed this session

### Slice 1 — T-038: closed windows are never actionable (P1 product defect)

- Reproduced on 2026-09-11: `vinnova-test-demo-smf-2026` (closed 2026-09-08) ranked **3rd of 22**
  with “Sök – kraven är uppfyllda”, and `orchestrate().next` proposed “Skriv utkast för fas 1”.
- `engine/deadlines.ts`: `isWindowClosed(grant, now)` — `closes` passed in the window's IANA zone;
  rolling entries are never closed.
- `engine/match.ts`: sort key status → window state (open/upcoming/closed) → phase → score;
  new `i18n` strings `rec.eligibleClosed`, `rec.conditionalClosed`, `rec.actUpcoming`.
- `agents.ts`: `suggestNext` drops closed windows from draft and pipeline actions.
- Tests: 6 cases in `test/match.test.mjs`, including a regression guard that the historical
  ordering at `NOW = 2026-09-04` is unchanged.

### Slice 2 — T-039: catalog freshness report (P2 automation)

- `engine/freshness.ts` (`catalogFreshness`, `ageInDays`, `DEFAULT_STALE_AFTER_DAYS = 90`),
  types in `types.ts`, exported from `index.ts`.
- `GET /v1/freshness?days=N`, `node lib/cli.js freshness [--days N]`, console banner on the
  Watcher view. Rows: `DEAD` → `CLOSED` → `STALE`, worst first; bilingual summary.
- Tests: `test/freshness.test.mjs` (6 cases) + API test for the endpoint.

### Slice 3 — T-040: data integrity, observability, CRM-surface tests (P2/P3)

- `src/profile.ts`: `validateProfileShape` wired into `requireProfile` and the company
  `PUT`/`POST` routes (a mistyped figure was previously stored and silently degraded every
  dependent rule to `unknown`).
- `src/api/server.ts`: `buildLogLine`/`logLine` — one JSON line per **5xx only** on `stderr`;
  `SALESOS_GRANTS_REQUEST_LOG=1` adds a per-request line. `days` validated on three routes;
  constant-time `x-api-key` (SHA-256 + `timingSafeEqual`); webhook `http(s)` scheme,
  `thresholdDays` 1–365; `AbortSignal.timeout(5_000)` in `engine/dispatch.ts`.
- Tests: +5 API cases (companies validation/round-trip, application lifecycle, logging,
  static serving + traversal) and +3 for query validation/webhooks.

### Slice 4 — documentation reconciliation

- Corrected the materially wrong statements found: README claimed “16 entries / Nordic rows not
  implemented” (it is 22 and both Nordic batches are merged); ARCHITECTURE said “six agents”,
  “16/20 rows” and “T-024 REVIEW” (seven agents, 22 rows, T-024 + T-036 DONE).
- Created `docs/status/{documentation-status,decisions-required,production-optimization-backlog,technical-debt,optimization-progress}.md`
  and declared their ownership in `docs/README.md` so they cannot become competing registers.
- Raised **HD-016** (expired catalog rows) instead of editing grant facts — `AGENTS.md` §3.4.

## Verification (every slice)

- `npm run build` clean; `npm test` **161 pass / 0 fail** under UTC, Europe/Stockholm,
  Pacific/Auckland and America/New_York (141 before this session).
- Live server probe: `/health`, `/v1/freshness`, `/v1/reminders?days=abc` → 400, `/` → 200.
- `git diff --stat` reviewed: no `data/grants/**` change, no secrets, no fixture changes.

## Next

- Human: answer **HD-016** (expired rows) and, when ready, **HD-014** (host/CRM contract).
- Then: per-request correlation id + richer `/health` (P2, unblocked), console empty state for
  packaged installs (P2), webhook host allowlist + idempotency (T-032, needs HD-014).
