# Optimization progress — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-11

Session branch: `arena/01a08e1b-salesos-grants` · base: `main` @ `18facc2` (merge of PR #11).

## Current highest priority

1. **P1 — expired catalog rows (HD-016):** needs a Human facts decision; the customer-facing
   harm is already neutralised by T-038.
2. **P1 — GitHub Actions signal (BL-014/BL-003):** external; verified still broken today.
3. **P2 — webhook host policy + idempotency (T-032):** blocked by HD-014.

## Completed this cycle

| Item | Area | What changed | Measured effect |
|---|---|---|---|
| T-038 | PRODUCT / UX | `isWindowClosed()`; window state added to the match sort key; closed/upcoming recommendation wording; next-actions filter | A call closed on 2026-09-08 moved from **3rd of 22** with “Sök – kraven är uppfyllda” to last among eligible rows with “fönstret är stängt”; it can no longer be proposed as a draft or pipeline action |
| T-039 | AUTOMATION | `src/engine/freshness.ts`, `/v1/freshness`, `cli freshness`, console banner | Manual point-in-time audit → one command; 22 rows classified in < 1 s; deterministic under any `TZ` |
| T-040 | RELIABILITY / DATA | `src/profile.ts` shape validation on inline profiles and company writes | Mistyped figures now 400 instead of silently degrading every dependent rule to `unknown` |
| T-040 | OBSERVABILITY | JSON error lines for 5xx only (`stderr`), optional per-request log | A corrupt runtime state is now recorded (verified: exactly one error line, none for 404s) |
| T-040 | TESTING | +5 API tests for companies, applications lifecycle, static serving, logging | Coverage of the CRM surface went from none to the primary workflow |
| T-040b | RELIABILITY | `http(s)`-only webhook URLs, `thresholdDays` 1–365, 5 s per-attempt timeout | A hung webhook target can no longer hold an API request open indefinitely |
| T-040c | API | `days` validated on `/v1/reminders`, `/v1/calendar.ics`, `/v1/freshness` | A typo no longer looks like “no deadlines” (empty 200 → 400) |
| T-040d | SECURITY | constant-time `x-api-key` comparison | Removes the timing side channel |
| T-040e | UX / PRIVACY | stale `formkok` default removed from the console | No real-customer identifier left in `web/app.js` |
| Docs | DOCUMENTATION | README/ARCHITECTURE/DATA-MODEL corrected (22 rows, seven agents, T-024/T-036 DONE); `docs/status/*` registers created; HD-016 raised | No document now claims the Nordic rows are unimplemented or the catalog has 16/20 rows |

## In progress

Nothing. Each shipped item is code-complete, tested and documented; the batch is left in a
consistent state.

## Next highest-value tasks

1. Per-request correlation id + richer `/health` (P2, unblocked, low risk).
2. Console empty state for a packaged install with no company profile (P2, unblocked).
3. Webhook host allowlist + dispatch idempotency (P2, gated by HD-014).
4. Tests for `/v1/briefing`, `/v1/aid`, `/v1/compare`, `/v1/orchestrate`, dispatch dry-run (P3).

## Blocked / questions

See [`decisions-required.md`](decisions-required.md): D-01 (HD-014), D-02 (HD-016),
D-03 (webhook host policy), D-04 (brand/UI), D-05 (freshness as CI gate).

## Production risks

- **No production deployment exists in this repo** — the API is an internal sidecar bound to
  loopback by default (HD-007). All changes are therefore low blast radius.
- Behaviour changes that a host client could notice: `days` validation (400), profile-shape
  validation (400), webhook URL/threshold validation (400), match ordering (closed calls last).
  All are additive strictness or correctness fixes; none removes data or changes a 2xx contract.
- No secrets, no `data/grants/**` changes, no schema migration in this batch.

## Documentation updated

`README.md` (SV + EN), `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`, `docs/README.md`,
`docs/STATUS.md`, `TASKS.md` (T-038/T-039/T-040), `HUMAN-DECISIONS.md` (HD-016),
`.cursor/EXECUTION_STATUS.md`, and the five `docs/status/*` registers.

## Tests performed

- `npm ci` → 0 vulnerabilities; `tsc -p tsconfig.json` clean.
- `npm test` → **161 pass / 0 fail / 0 todo** under `TZ=UTC`, `Europe/Stockholm`,
  `Pacific/Auckland` and `America/New_York` (suite was 141 before this batch: +15 new tests).
- CLI: `freshness`, `list`, `match` smoke; live server probed on 127.0.0.1:3000 for
  `/health`, `/v1/freshness`, `/v1/reminders?days=abc` (400), `/` (200).

## Expected impact

- Consultants no longer chase calls that closed (2 of 22 rows today, growing over time).
- Catalog decay is detected automatically instead of by manual audit.
- CRM-style profile writes fail loudly instead of quietly degrading eligibility.
- Server-side failures leave a trace.
