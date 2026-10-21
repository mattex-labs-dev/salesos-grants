# Optimization progress — `salesos-grants`

> **Documentation status:** HISTORICAL SESSION REPORT — current state is in `docs/STATUS.md` and `BLOCKERS.md`.
> **Last reviewed:** 2026-10-11
> HD-014 was resolved for standalone operation on 2026-10-10. Human approved the isolated/ephemeral `self-hosted, linux, x64` pool and the workflow was updated; hosted-run verification is still pending. Do not treat the 2026-09-17 queue below as current.

Session branch at time of report: `arena/01a0930f-salesos-grants` · base: `main` @ `6ac147d` (merge of PR #12; the tree also carries PR #13 = T-038…T-046).

## Current highest priority (2026-09-17)

0. **P3 — console style policy tightened (T-054): MERGED** (`8378017`, PR #17, 2026-09-18). The last
   self-imposed concession in the response policy is gone: the 19 inline `style`
   attributes and the inline style block that forced `'unsafe-inline'` into
   `style-src` now live as classes in `web/styles.css`, and
   `test/console-style-policy.test.mjs` fails if inline styling comes back. Two
   rendering changes are documented rather than hidden (`.boot` padding preserved,
   body font now the design font). Evidence: `docs/integration/T-054.md`.
   **Note:** this was the last item in the follow-up list that needs no host, no
   Human decision and no browser. The remaining queue is host/decision-bound
   (`INFRA-TARGET-HOST-VERIFY-001`, HD-014, HD-016).

1. **P1 — public host serving + a remote-crash fix (T-052): MERGED** (`8378017`, PR #17, 2026-09-18). The Human named the
   target host on 2026-09-18 (`grants.salesos.se`, HD-017), which made two things
   concrete: the console needs a response policy that matches its real resource use,
   and a request from the public internet must never be able to kill the process.
   Every response now carries one CSP + companion headers; the public origin is
   configured (`SALESOS_GRANTS_PUBLIC_HOST`/`_PUBLIC_ORIGIN`) or derived from the proxy
   headers; `/health` reports it. Measured and fixed: one request with a malformed
   `Host` header exited the process with code 1 and hung the client. Runbook:
   `docs/deployment/public-host-grants-salesos-se.v1.md`.
   **Next after this:** infra lane for DNS/TLS/proxy (`INFRA-TARGET-HOST-VERIFY-001`,
   now partly answered) and the Human decisions still open in HD-014/HD-016.

2. **P2 — host adapter boundary + capability flags (T-051): MERGED** (`8378017`, PR #17, 2026-09-18). HD-014 (DECIDED
   2026-09-16, option B) asked for a reserved flag mechanism and a narrow,
   contract-first adapter; both now exist with 27 new tests, a live probe and a
   machine-readable contract (`GET /v1/contract`, `cli host-contract --verify`).
   Everything is OFF by default and nothing is wired to a live host.
   **Next after this:** `INFRA-TARGET-HOST-VERIFY-001` (other lane) — T-032/T-014
   stay gated on the deployment answer, not on further module work.

## Still open (nothing here is module-side work Arena can start alone)

1. **P1 — expired catalog rows (HD-016): decided 2026-09-11** — rows stay with honest closed
   wording; recurring rows are updated when the next round is published and source-dated; the
   Human remains the fact gate per row. Only the per-row re-verification remains.
2. **P1 — GitHub Actions signal (BL-014/BL-003):** external; still broken (delegated to a
   GitHub-admin-capable Human/agent).
3. **P1 — outbound webhook IP policy, deployment half:** the code shipped inert in **T-032b**
   (`SALESOS_GRANTS_WEBHOOK_IP_POLICY`, default `off`); switching it on and naming the internal
   hosts is the operator/Human call, now with a known host
   (`docs/deployment/public-host-grants-salesos-se.v1.md` §3).
4. **P2 — host persistence/channel (T-014) and non-dry-run dispatch permission:** HD-014 Q2–Q5,
   still unanswered and deliberately not invented.
5. **Infra — DNS/TLS/proxy/firewall for `grants.salesos.se`:** agent-infra's lane;
   `INFRA-TARGET-HOST-VERIFY-001` is partly answered (the name is known), the verification is not.
6. ~~**P3 — CLI coverage + dead exports:**~~ resolved 2026-09-12 (T-048/T-049).
7. ~~**P3 — console style policy (`unsafe-inline`):**~~ resolved 2026-09-18 (**T-054**).

The unblocked module-side backlog is now empty: every remaining item needs a Human decision, an
operator action or the infra lane.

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
| T-041 | OBSERVABILITY | `x-request-id` on every response (echoed when well-formed, otherwise generated) + the id in the 5xx log line | A customer report can now be matched to a log line; a header can no longer smuggle control characters into logs |
| T-041 | SECURITY | `SALESOS_GRANTS_WEBHOOK_HOSTS` host allowlist, enforced at subscription time (D-03 choice) | Outbound webhooks can be locked to named hosts with no behaviour change when the variable is unset |
| T-042 | UX | Console empty state: create-profile form when no company profile exists (packaged installs ship no `data/companies`) | A host install no longer shows a bare `offline`/`companyId required` error; verified end-to-end against a package-layout data dir (empty → create → 22 matches) |
| T-043 | TESTING | 6 new tests: `/v1/orchestrate`, `/v1/briefing` (sv+en), `/v1/aid`, `/v1/compare`, dispatch dry-run, `/health` | The read surfaces that every client depends on went from zero coverage to the full response shape |
| T-043 | OBSERVABILITY | `/health` now reports `runtimeState: ok\|error` and answers 503 when the runtime state is unreadable | A corrupt state file fails a health probe instead of hiding until the next write; no state contents are exposed |
| T-044 | RELIABILITY | Dispatch idempotency: `dispatchLog` in runtime state keyed by (hook, grant, closing date); failed sends are not recorded; `force: true` re-sends | A repeated dispatch no longer spams a webhook target — verified end-to-end (2nd dispatch = 0 posts), and a mutation check proves the test catches the regression |
| T-045 | INFRASTRUCTURE | Catalog reload without a restart: `catalogSignature()` (mtime+size) checked per request behind a 2 s throttle; failed reloads keep the last good catalog and degrade `catalogState` in `/health` | A catalog correction is served without a restart, and a bad edit can no longer break a running instance |
| T-046 | OBSERVABILITY | `GET /v1/metrics`: per-route count, 5xx count and latency percentiles from a bounded reservoir (200 samples/route, 100 labels max) | "Is it slow, and where" is now answerable without adding a dependency; route labels cannot carry identifiers |
| T-047 | UX / COPY | `countNoun()` in `src/i18n.ts` applied to deadline notes, the briefing, next-actions, the freshness summary and the console banner (`web/app.js`) | "om 1 dagar", "1 dagar kvar", "1 stängda engångsutlysningar", "1 frågor" and their English equivalents now agree in number; `test/plural.test.mjs` (5 cases) guards it |
| T-048 | CLI / TESTING | `--help` lists all ten subcommands; `daysFlag()` validates `--days` on `reminders`/`calendar`/`freshness`; `test/cli.test.mjs` (12 cases) spawns every subcommand incl. the live `server` boot | `strategy`/`calendar` are discoverable; `--days abc` now exits 1 instead of silently reporting "no deadlines"; every CLI path has subprocess coverage |
| T-049 | DEVELOPER EXPERIENCE | Removed `matchGrantAll` (`server.ts`) and the unused `EMPTY` exports (`persist.ts`, `outcomes.ts`) | No dead exports masquerading as public API; documented `lib/index.js` surface unchanged |
| Docs | DOCUMENTATION | README/ARCHITECTURE/DATA-MODEL corrected (22 rows, seven agents, T-024/T-036 DONE); `docs/status/*` registers created; HD-016 raised | No document now claims the Nordic rows are unimplemented or the catalog has 16/20 rows |

## In progress

Nothing. Each shipped item is code-complete, tested and documented; the batch is left in a
consistent state. (The 2026-09-12 session added T-047 and reconciled the registers below.)

## Next highest-value tasks

1. DNS-resolved IP/metadata-range blocking for webhooks (P2, **gated by HD-014** — Human asked to
   keep it blocked). The idempotency half of that item shipped in T-044; only the part that needs
   the host contract remains.
2. Nothing is left unblocked — every remaining item needs a Human decision (HD-014) or a GitHub
   admin (BL-014/BL-003), or a fresh primary source (regional FI).

## Blocked / questions

See [`decisions-required.md`](decisions-required.md). Closed this cycle: **D-02** (HD-016 keep
honest wording), **D-03** (allowlist chosen; IP policy deferred), **D-05** (no CI gate).
Still open: **D-01** (HD-014 — Human asked to keep it blocked and spend effort elsewhere) and
**D-04** (brand/UI, low urgency).

## Production risks

- **No production deployment exists in this repo** — the API is an internal sidecar bound to
  loopback by default (HD-007). All changes are therefore low blast radius.
- Behaviour changes that a host client could notice: `days` validation (400), profile-shape
  validation (400), webhook URL/threshold validation (400), match ordering (closed calls last).
  All are additive strictness or correctness fixes; none removes data or changes a 2xx contract.
- No secrets, no `data/grants/**` changes, no schema migration in this batch.

## Documentation updated (2026-09-12 session)

`README.md` (CLI examples), `TASKS.md` (T-047/T-048/T-049), `docs/STATUS.md` (two snapshots +
newest-first reorder), `HUMAN-DECISIONS.md` (header), `.cursor/EXECUTION_STATUS.md`, and the five
`docs/status/*` registers (`decisions-required`, `technical-debt`,
`production-optimization-backlog`, `optimization-progress`). No `data/grants/**` change; no grant
facts touched.

## T-051 (2026-09-17) — session report

| Item | What changed | Measured effect |
|---|---|---|
| T-051 | `src/capabilities.ts` (flags, default OFF) · `src/host/contract.ts` (typed v1 descriptor + deterministic digest + compatibility rule) · `src/host/adapter.ts` (stateless port) · `GET /v1/contract` · host-mode 403 guards · `cli host-contract [--verify]` | A host product can now integrate against a **typed, versioned, testable** boundary instead of engine internals. In-process and sidecar answers are proven identical; the port keeps working while the local runtime store is corrupt (no hidden state); a mistyped flag can never enable a path, and `/health` names it. |
| Verification | 27 new tests (contract 7, capabilities 9, adapter 10, CLI +1) | Suite **240 pass / 0 fail** in four timezones; two mutation checks fail as expected; live standalone + host-mode probes recorded in `docs/integration/T-051.md`. |

## Tests performed (2026-09-12 session)

- `npm ci` → 0 vulnerabilities; `tsc -p tsconfig.json` clean.
- `npm test` → **212 pass / 0 fail / 0 todo** under `TZ=UTC`, `Europe/Stockholm`,
  `Pacific/Auckland` and `America/New_York` (195 before this session: +17 tests across
  `test/plural.test.mjs` and `test/cli.test.mjs`; both mutation-checked).
- `scripts/ci-local.sh` → 6/6 jobs PASS (Node 20/22 × UTC/Stockholm/Auckland), identical TAP
  results in all jobs (timezone parity), exactly one smoke marker each, package-boundary clean.
- Packaged-layout run (`SALESOS_GRANTS_DATA_DIR` containing only `grants/`): `/v1/companies` →
  `[]`, `POST /v1/companies` → 201, `/v1/orchestrate` → 22 matches + 4 next actions,
  non-numeric figure → 400.
- CLI: `freshness`, `list`, `match` smoke; live server probed on 127.0.0.1:3000 for
  `/health`, `/v1/freshness`, `/v1/reminders?days=abc` (400), `/` (200).

## Expected impact

- Consultants no longer chase calls that closed (2 of 22 rows today, growing over time).
- Catalog decay is detected automatically instead of by manual audit.
- CRM-style profile writes fail loudly instead of quietly degrading eligibility.
- Server-side failures leave a trace.
