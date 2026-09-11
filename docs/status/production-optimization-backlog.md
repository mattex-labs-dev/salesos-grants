# Production optimization backlog — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-11

Every item below was **discovered by comparing documentation against the running code**,
not invented. Priority uses the value model in the review brief: P0 security/data-loss,
P1 broken customer workflow or lost business, P2 high value, P3 medium, P4 polish.
Within a level, high value × confidence ÷ (effort × risk) wins.

Status lifecycle: `DISCOVERED → VERIFIED → PRIORITIZED → IN PROGRESS → TESTING → DONE`
(also `BLOCKED`, `SUPERSEDED`).

## Shipped this cycle (2026-09-11)

| ID | Title | Area | Priority | Benefit |
|---|---|---|---|---|
| T-038 | Closed windows must not be presented as actionable | PRODUCT / UX | **P1** | A call that closed on 2026-09-08 no longer ranks 3rd of 22 with “Sök – kraven är uppfyllda”, and next-actions never propose drafting or tracking it. Closed calls move below every submittable one; wording becomes “window is closed” / “prepare — opens later”. |
| T-039 | Catalog freshness report | AUTOMATION / PRODUCT | **P2** | Replaces a manual, point-in-time audit document with a deterministic report (CLI + `/v1/freshness` + console banner). 15 lines of shell output now answer “which rows are dead, closed or stale?” |
| T-040 | Profile validation + 5xx logging + CRM test coverage | RELIABILITY / DATABASE / TESTING | **P2** | Bad figures are rejected at the boundary instead of silently degrading every match to `needs-review`; server-side failures are diagnosable; the company/application surface is covered by tests. |
| T-040b | Webhook input validation + 5 s timeout | RELIABILITY / SECURITY | **P3** | `file:`-style URLs and nonsense thresholds are rejected; a hung webhook target can no longer hold an API request open indefinitely. |
| T-040c | Query-parameter validation (`days`) | API | **P3** | `?days=abc` returned an empty **200** list (indistinguishable from “no deadlines”); it is now a 400. |
| T-040d | Constant-time API key comparison | SECURITY | **P3** | Removes a timing side channel on `x-api-key` (SHA-256 + `timingSafeEqual`). |
| T-040e | Console default company id | UX / PRIVACY | **P4** | Removed the stale `formkok` default (a real customer identifier) from `web/app.js`. |
| T-041 | Correlation id + webhook host allowlist | OBSERVABILITY / SECURITY | **P2** | Every response carries `x-request-id` and the id appears in the 5xx log line; `SALESOS_GRANTS_WEBHOOK_HOSTS` can lock outbound webhooks to named hosts without breaking existing setups. |

## Open backlog

### P1 — Expired catalog rows (HD-016) — **decision taken 2026-09-11**
- **Area:** PRODUCT / DATA · **Status:** POLICY DECIDED (per-row fact review still Human-only)
- **Problem:** 2 of 22 rows have closed windows (`vinnova-test-demo-smf-2026` is non-recurring
  and therefore dead; `eurostars` is closed until the next call).
- **Evidence:** `node lib/cli.js freshness` (2026-09-11).
- **Value:** catalog accuracy is the product's core promise; a dead row wastes consultant time.
- **Risk of acting without the decision:** `AGENTS.md` §3.4 forbids agents from changing grant
  facts — inventing a new window is worse than leaving the row closed.
- **Decision:** keep the row with honest closed wording; update recurring rows when the next
  round is published and source-dated; the Human verifies each change against the primary source.
  No agent edits `data/grants/**` (AGENTS.md §3.4).
- **Customer impact now:** low — T-038 already prevents the row from being recommended.

### P1 — GitHub Actions produces no signal (BL-014 / BL-003)
- **Area:** INFRASTRUCTURE · **Status:** BLOCKED (external, GitHub-admin capable Human/agent)
- **Problem:** every `build-test` job fails in 2–5 s with zero steps executed (verified again
  today on `main` run `34484262931` and on PR branches).
- **Evidence:** `gh run list` (2026-09-11); all runs `completed/failure`, 3–8 s.
- **Value:** merge-time signal and required checks are the governance contract in `AGENTS.md` §5.
- **Recommended action:** local matrix (`npm run ci:local`, PR #12) as interim evidence; the
  runner/billing/quota check remains with a GitHub admin. **Not a code defect** — do not "fix"
  the workflow content again.

### P2 — Outbound webhook idempotency and IP policy (T-032 remainder)
- **Area:** SECURITY / RELIABILITY · **Status:** PARTIALLY DONE (allowlist shipped) / BLOCKED on D-01
- **Problem:** repeated dispatches send duplicate payloads — no idempotency key, no
  "already sent" record; and DNS-resolved IP/metadata ranges are not blocked.
- **Evidence:** `fireDispatch` posts on every call; `webhookHostAllowed()` only compares hostnames.
- **Recommended action:** a per-`hookId`+deadline dedup key in runtime state; add IP-range
  blocking once the deployment model (HD-014) says what "internal" means.
- **Dependencies:** HD-014 (deployment model) decides what "internal" means.

### P2 — Console has no usable empty state when no company profile exists
- **Area:** UX · **Status:** DISCOVERED · **Effort:** low
- **Problem:** in a packaged install (`data/companies` is not shipped) `/v1/companies` is empty,
  so the console keeps `companyId = ''` and `/v1/orchestrate` answers 400 — the user sees a
  generic error instead of "create your first company profile".
- **Evidence:** `web/app.js` fallback `if (!companies.some(...) && companies[0])`; `package.json.files`.
- **Recommended action:** explicit empty state with a create-profile form (POST `/v1/companies`).

### P3 — Metrics and dependency health beyond the correlation id
- **Area:** OBSERVABILITY · **Status:** PRIORITIZED · **Effort:** low-medium
- **Problem:** the correlation id (T-041) ties a report to a log line, but there are no latency
  metrics and `/health` does not report whether the runtime state is readable.
- **Recommended action:** extend `/health` with `runtimeState: ok|error` **without** leaking
  contents; add duration percentiles only if a real performance question appears.

### P3 — Catalog is loaded once per server instance
- **Area:** PERFORMANCE / INFRASTRUCTURE · **Status:** DISCOVERED
- **Problem:** `createServer` calls `loadGrants()` once; catalog corrections require a restart.
- **Evidence:** `src/api/server.ts` `const grants = loadGrants();`.
- **Recommended action:** mtime-checked reload (or an explicit `POST /v1/admin/reload` behind the
  API key). Only worth it once the host actually edits data at runtime (HD-014).

### P3 — Brand/UI drift between `branding/` and `web/`
- **Area:** UX · **Status:** BLOCKED on D-04
- **Problem:** the shipped console uses its own pine/gold palette; the brand guide and
  `UI_IMPLEMENTATION.md` describe a different shell and platform components that do not exist here.
- **Recommended action:** decide after the host-shell question (HD-014) — see `decisions-required.md` D-04.

### P3 — Dead/undocumented exports
- **Area:** DEVELOPER EXPERIENCE · **Status:** DISCOVERED (see `technical-debt.md`)
- **Items:** `matchGrantAll` re-export in `src/api/server.ts`, `EMPTY` in `src/persist.ts`,
  `EMPTY` in `src/engine/outcomes.ts` — no references in `src`, `test` or `web`.
- **Recommended action:** remove in a deliberate breaking-change window (deep imports are possible
  even though `lib/index.js` is the documented surface).

### P3 — Test coverage gaps outside the CRM surface
- **Area:** TESTING · **Status:** DISCOVERED
- **Untested today:** `/v1/briefing`, `/v1/aid`, `/v1/compare`, `/v1/orchestrate`,
  `/v1/reminders/dispatch` (dry-run), CLI commands other than `list`/`match`, `recoverRuntime()`.
- **Recommended action:** add integration tests in business-risk order (briefing → orchestrate →
  dispatch dry-run → CLI smoke).

### P4 — Copy polish
- **Area:** UX · **Status:** DISCOVERED
- Swedish countdown reads "1 dagar" (should be "1 dag"); briefing uses "om 1 dagar".
- **Recommended action:** a small pluralisation helper in `i18n.ts`; only after higher-value work.

## Dependency-aware execution sequence

```text
BL-014 / required checks (external)   ─┐
HD-014 host contract (Human)          ─┼─► T-032 (webhook policy + idempotency)
HD-016 expired rows (Human)           ─┘        │
                                                ▼
catalog accuracy ─► freshness automation ─► CI reporting (D-05) ─► customer-facing trust
```
