# SalesOS host/CRM contract v1 — decision pack (T-026)

> **Documentation status:** Historical decision pack (reviewed 2026-10-11)
> **Superseded for current scope:** Human resolved HD-014 by choosing restricted standalone operation; no live wiring is authorized. The alternatives and questions below are retained as history/reference, not as current instructions.

_Date: 2026-09-07_

_Status: proposal / decision pack only_

_Scope: documentation and governance only — no live wiring, no secrets, no customer data movement._

## 1. Why this exists

`@salesos/grants` is now useful as a standalone grants module: it has a curated catalog,
strict matching semantics, application drafts, a local agent console, local pipeline state,
reminders, ICS export and optional webhook dispatch. The remaining T-014 question is not
whether local persistence works; it is **how SalesOS should own and exchange live company,
application and reminder data**.

HD-008 currently keeps the product standalone. HD-014 is therefore the gate before any work
that connects this module to a real SalesOS host, CRM, database, webhook target or customer
data flow.

## 2. Current repository facts

These are implementation facts already present in the repo; this document does not change
them.

| Capability | Current behavior | Evidence |
|---|---|---|
| Library mode | SalesOS can import the core functions directly. | `src/index.ts`; README library section |
| Standalone API/console | `npm start` serves the API and SPA. The server binds `127.0.0.1` by default and can be exposed only by explicit host config. | `src/api/server.ts`, `src/cli.ts`, README API-security section |
| API hardening | `/v1/*` supports optional `x-api-key`, 1 MiB default body limit, strict JSON/body/lang handling and configurable CORS. | T-010 / HD-007; `src/api/server.ts`; `test/api.test.mjs` |
| Seed profiles | `data/companies/*.json` can provide non-private seed profiles. | `src/persist.ts` |
| Local runtime state | Runtime companies, applications and webhooks use validated/versioned v1 state in `data/runtime/state.json` or `SALESOS_GRANTS_RUNTIME_DIR`; locked atomic writes and explicit `.bak` recovery prevent silent corruption-to-empty. The path is gitignored and remains demo-only. | `src/persist.ts`; `test/persist.test.mjs`; `.gitignore`; `docs/DATA-MODEL.md` |
| Pipeline records | `ApplicationRecord` stores one company × grant status row with optional notes, requested SEK and checklist. | `src/types.ts`; `/v1/applications` routes |
| Reminders | `/v1/reminders` and `/v1/calendar.ics` are read-only deadline views; `/v1/reminders/dispatch` previews by default and sends only when POST body has `dryRun: false`. | `src/api/server.ts`; `src/engine/reminders.ts`; `src/engine/dispatch.ts` |
| Dispatch retry | Live dispatch retries 429/500/502/503/504 up to three attempts and treats an empty reminder set as 204 without network fetch. | `src/engine/dispatch.ts`; `test/dispatch.test.mjs` |
| Packaging | Git dependency with `prepare`; npm package content stays tight and excludes `web/`/`docs/` for now. | HD-002; `package.json` |

## 3. Non-goals for this task

T-026 does **not** implement any of the following:

- no new API route or changed API behavior;
- no database table or external CRM write;
- no background worker;
- no production webhook target;
- no secret storage;
- no customer profile restoration or movement from `data/companies/private/`;
- no change to grant catalog data, eligibility rules, deadlines, amounts or tests.

## 4. Canonical data boundary

The safest contract is to keep `salesos-grants` as a deterministic grants engine and make
SalesOS the system of record for live customer data.

### 4.1 Inputs from SalesOS to grants

| Input | Minimum fields | Optional fields used when available | Notes |
|---|---|---|---|
| `CompanyProfile` | `id`, `name`, `country` | `region`, `employees`, `revenue`, `balanceTotal`, `foundedYear`, `stateAidLast3Years`, `distributedProfits`, `hasPrototype`, `trlEstimate`, `markets[]`, `partnersCountries[]`, `consortiumSize`, `projectTags[]`, content fields and budget | Unknown values are allowed and must remain unknown; never infer or coerce facts silently. |
| Match request | `company` or `companyId`, `lang` | fixed `now` for deterministic reporting | Inline `company` is best for stateless host-owned persistence; `companyId` requires shared/local runtime state. |
| Draft request | `company` or `companyId`, `grantId`, `lang` | fixed `now` only if the host needs byte-stable output | Draft quality depends on optional content fields. |

### 4.2 Outputs from grants to SalesOS

| Output | Purpose | Host action |
|---|---|---|
| `MatchResult.matches[]` | Ranked opportunity list with status, score, rule outcomes, urgency and recommendation. | Store only derived snapshots if needed; otherwise recalculate on demand. |
| `followUpQuestions[]` | Missing facts that block or weaken eligibility. | Convert to SalesOS tasks/CRM field requests. |
| `ApplicationRecord` | Pipeline row for one company × grant. | Prefer SalesOS-owned persistence; local runtime is acceptable only for standalone/demo. |
| `DeadlineReminder[]` | Grants whose windows close within a threshold. | Create SalesOS tasks/notifications; ensure dedup/idempotency. |
| Strategy/report markdown | Advisor-facing phase plan and de minimis context. | Store as generated artefact with timestamp if used in customer dialogue. |

### 4.3 Data that should not cross the boundary by default

- secrets, API keys, OAuth tokens or CRM credentials;
- raw private e-mail threads or background docs;
- unapproved customer PII beyond the fields needed for grant matching/application drafting;
- gitignored private profiles unless the Human explicitly restores/exports them for a controlled engagement.

## 5. Integration options

### Option A — In-process module inside a SalesOS backend

SalesOS depends on `github:GuyverX2/salesos-grants` and calls exported functions directly.
The SalesOS backend owns persistence and passes `CompanyProfile` objects inline.

| Dimension | Assessment |
|---|---|
| Pros | Lowest latency; no network hop; no CORS; no separate sidecar secrets; easiest way for SalesOS to remain system of record. |
| Cons | Requires a Node/TypeScript host or wrapper in the SalesOS backend; host must schedule reminders itself; console SPA delivery still needs a separate packaging decision because `web/` is not shipped. |
| Data posture | Best: customer data stays inside SalesOS; grants module can be stateless. |
| Suitable when | SalesOS has a backend that can import the package and map CRM fields to `CompanyProfile`. |

Recommended adapter shape, as documentation only:

```ts
interface SalesOSGrantEnginePort {
  match(company: CompanyProfile, lang: 'sv' | 'en', now?: Date): MatchResult;
  draft(company: CompanyProfile, grantId: string, lang: 'sv' | 'en', now?: Date): string;
  reminders(lang: 'sv' | 'en', maxDays: number, now?: Date): DeadlineReminder[];
}
```

### Option B — Loopback sidecar behind the SalesOS backend

Run `@salesos/grants` as a separate process bound to loopback (`127.0.0.1`) or an internal
network address. SalesOS calls the `/v1/*` API server-side. A reverse proxy may expose only
SalesOS-owned routes to browsers.

| Dimension | Assessment |
|---|---|
| Pros | Uses the existing API and console; separates release cadence; can be deployed next to a non-Node host. |
| Cons | Needs process supervision, health checks, API-key injection and a clear runtime-state decision. Browser code must not call localhost directly. |
| Data posture | Good if SalesOS passes inline `company` objects and treats local runtime as demo-only; weaker if the sidecar becomes an unsynchronised second system of record. |
| Suitable when | SalesOS cannot import the package directly or wants an independently deployed service. |

Minimum sidecar contract:

- bind default remains loopback;
- `SALESOS_GRANTS_API_KEY` is injected by the deployment environment, never committed;
- `SALESOS_GRANTS_CORS_ORIGIN` is locked to the SalesOS origin if a browser-facing proxy ever reaches the sidecar;
- SalesOS calls `/health` for readiness and `/v1/match`, `/v1/draft`, `/v1/reminders`, `/v1/calendar.ics` as needed;
- `/v1/companies`, `/v1/applications` and `/v1/webhooks` are disabled by policy or treated as local-demo state unless HD-014 explicitly makes the sidecar system of record.

### Option C — External CRM/event adapter

Keep `salesos-grants` standalone and add a future adapter that reads/writes through an
external CRM or queue. Deadline and pipeline events flow through CRM-native objects.

| Dimension | Assessment |
|---|---|
| Pros | Fits organisations where CRM is the real workflow engine; can reuse CRM auth, assignments and notifications. |
| Cons | Highest integration complexity; requires vendor-specific schemas, secrets, rate limits, retries, idempotency keys and data-processing review. |
| Data posture | Depends on CRM agreement and field-level minimisation; must be reviewed before any implementation. |
| Suitable when | Human confirms the target CRM and wants grant pipeline tasks created there rather than in SalesOS-owned storage. |

Minimum event contract, if chosen later:

```json
{
  "service": "salesos-grants",
  "event": "deadline|application.updated|followup.created",
  "companyId": "...",
  "grantId": "...",
  "idempotencyKey": "companyId:grantId:event:yyyy-mm-dd",
  "occurredAt": "ISO-8601",
  "payload": {}
}
```

## 6. Options to reject unless explicitly approved

| Pattern | Why it is rejected by default |
|---|---|
| Public unauthenticated grants API | Contradicts HD-007 internal-sidecar outcome; leaks customer/profile-derived data if write routes are exposed. |
| Browser-to-`localhost` sidecar | The user's browser is not the sandbox/host; localhost points to the user's machine, not the service. Use SalesOS backend/proxy. |
| Sidecar as silent second CRM | Causes data drift: SalesOS and `data/runtime/state.json` can disagree on pipeline status and profile fields. |
| Agent FX conversion or unapproved grant fact edits | Violates the data protocol; grant amounts/deadlines/eligibility require source evidence and Human approval. |
| Secrets in repo or runtime JSON | Violates AGENTS rule 6; credentials must be injected by deployment/secret manager. |

## 7. Historical recommendation (as of 2026-09-11)

This recommendation is retained as the record of the proposal; the current Human decision is in
`HUMAN-DECISIONS.md` HD-014 and `docs/HD-014-status-v1.md`. For the chosen standalone scope:

1. Use library mode or POST inline `company` objects for experiments.
2. Treat `data/runtime/state.json` as local/demo state only.
3. Keep webhook dispatch in `dryRun` unless a controlled target, idempotency policy and secret
   injection path are confirmed.
4. Do not ship `web/` in the package or expose the sidecar publicly.
5. Turn this document into the HD-014 answer checklist before implementation.

If the Human wants a default future implementation path, choose **Option A** when SalesOS has
a Node-compatible backend and **Option B** only when a separate process boundary is required.
Option C should wait for a named CRM/vendor and legal/data-processing confirmation.

## 8. Historical questions (answered for the current scope by HD-014, 2026-10-10)

The choices below are retained for audit/history. They are not pending questions for the chosen
standalone model; any future integration needs a new explicit decision.

| # | Decision | Recommended answer |
|---|---|---|
| 1 | Integration mode | A: in-process module if SalesOS backend can import it; otherwise B: loopback sidecar. |
| 2 | System of record | SalesOS owns company profiles and application pipeline; grants local runtime is demo/cache only. |
| 3 | Company profile mapping owner | SalesOS host maps CRM fields to `CompanyProfile`; grants module never infers missing facts. |
| 4 | Runtime writes | Disable/avoid `/v1/companies`, `/v1/applications`, `/v1/webhooks` in production unless explicitly chosen. |
| 5 | Live reminder dispatch | Keep `dryRun` until target URL, idempotency key, retry policy and secret injection are approved. |
| 6 | Secrets | Deployment secret manager/environment only; no repo files and no runtime JSON secrets. |
| 7 | Browser exposure | Browser talks to SalesOS backend/proxy, never directly to localhost sidecar. |
| 8 | Package/web assets | Keep `web/` repo/runtime-only until a host packaging story is chosen. |
| 9 | Data retention | Store only minimum derived snapshots needed for SalesOS tasks/reports; avoid raw private background material. |
| 10 | First implementation task after decision | Split into a narrow adapter task with tests, not a broad CRM migration. |

## 9. Historical next-task proposal (T-051 has already implemented the adapter boundary)

This proposal records the narrow first step that followed the earlier option-B note. The Human's
2026-10-10 decision keeps that boundary dormant and does not authorize live integration.

- **Title:** SalesOS host adapter boundary
- **Scope:** add a small adapter interface and tests around stateless `CompanyProfile` input;
  optionally document sidecar deployment config if Option B is chosen.
- **Must not:** add real CRM credentials, transmit private customer data, make live webhook
  calls by default, or change grant facts.
- **Acceptance:** local tests green, no secrets, data minimisation documented, and browser-facing
  code uses only SalesOS-relative URLs/proxy routes.
