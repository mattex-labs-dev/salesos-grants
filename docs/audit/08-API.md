# 08 — API audit

## Gemensamt kontrakt

- **Prefix:** `/v1`; ingen formell OpenAPI/JSON Schema-fil hittades.
- **Auth:** alla `/v1/*` kräver `x-api-key` **endast när** `SALESOS_GRANTS_API_KEY` är satt; `/health` och statics är alltid öppna (`src/api/server.ts:661-669`).
- **Authorization:** ingen principal, role, tenant eller ownership-check på någon route.
- **Validation:** strict `lang`, `now`, `days`, JSON/body size; profile/catalog validation är god. Body max 1 MiB.
- **Response:** resource-specifika JSON-objekt/arrayer och `{error}` vid fel; ingen konsekvent envelope/pagination/versioned schema.
- **Rate limit:** MISSING.
- **Logging/metrics:** request-id på svar; 5xx JSON-loggar; in-memory metrics. 4xx loggas endast med optional verbose flagga.

## Endpoint inventory

`A = global optional API key`, `T = endpoint har verifierbar testreferens`, `D = README API-tabell.` Alla har **ingen per-resource authorization**.

| Route/metod | Funktion | Input/validering | Auth | Test | Docs | Status |
|---|---|---|---|---|---|---|
| `GET /health` | readiness/config counts | none | public | T | D | IMPLEMENTED |
| `GET /v1/metrics` | in-memory latency stats | none | A | T | D | IMPLEMENTED |
| `GET /v1/contract` | host contract/capability state | none | A | T | — | IMPLEMENTED, undocumented |
| `GET /v1/stats` | catalog/runtime counts | `now/lang` | A | T | — | IMPLEMENTED, undocumented |
| `GET /v1/agents` | agent descriptors | lang | A | indirect | — | IMPLEMENTED, undocumented |
| `GET /v1/grants` | filtered catalog list | type/q/lang/now | A | T | D | IMPLEMENTED |
| `GET /v1/grants/:id` | grant detail | route id/lang/now | A | T | D | IMPLEMENTED |
| `GET /v1/companies` | profile summaries | lang | A | T | — | IMPLEMENTED, undocumented |
| `GET /v1/companies/:id` | profile/detail | route id | A | T | D (only id form) | IMPLEMENTED |
| `POST/PUT /v1/companies/:id` | upsert/merge profile | profile shape | A | T | D incomplete | PARTIAL authz |
| `POST /v1/companies` | create profile | id/name/country + shape | A | T | — | PARTIAL authz |
| `GET /v1/companies/:id/completeness` | profile completeness | route id | A | indirect | — | IMPLEMENTED, undocumented |
| `GET/POST /v1/match` | match company/catalog | id or inline profile | A | T | D | IMPLEMENTED |
| `GET/POST /v1/draft` | Markdown draft | id/inline profile + grantId | A | T | D | IMPLEMENTED |
| `GET/POST /v1/orchestrate` | aggregate agent output | id/inline profile | A | T | D | IMPLEMENTED |
| `GET /v1/briefing` | speech-oriented briefing | companyId | A | T | D | IMPLEMENTED |
| `GET /v1/reminders` | deadline list | days/closed/now | A | T | D | IMPLEMENTED |
| `GET/POST /v1/applications` | list/upsert pipeline | companyId, grantId, status | A | T | D | PARTIAL authz |
| `PATCH/DELETE /v1/applications/:id` | mutate/delete pipeline | id/body | A | T | D incomplete | PARTIAL authz/audit |
| `GET/POST /v1/webhooks` | list/create subscription | http(s), threshold 1–365 | A | T | D | PARTIAL SSRF/authz |
| `DELETE /v1/webhooks/:id` | remove subscription | id | A | T | D incomplete | PARTIAL authz/audit |
| `GET /v1/strategy` | phase plan | companyId | A | T | D | IMPLEMENTED |
| `GET /v1/aid` | de minimis | companyId | A | T | D | IMPLEMENTED |
| `GET /v1/freshness` | stale/closed report | days/now | A | T | D | IMPLEMENTED |
| `GET /v1/calendar.ics`, `/calendar` | calendar download | days/now | A | T | README om `.ics` | IMPLEMENTED; alias undocumented |
| `GET /v1/report` | Markdown report download | companyId | A | T | D | IMPLEMENTED |
| `GET /v1/compare` | selected matches | companyId, ids | A | T | D | IMPLEMENTED |
| `GET/POST /v1/reminders/dispatch` | preview/send callbacks | dryRun/force | A | T | D | PARTIAL; external side effect |

## API-001 — MEDIUM — Inga rate limits, principals eller resursbehörighet

- **Evidence:** global API-key guard är enda check (`src/api/server.ts:661-669`); exempelvis company/application CRUD använder route-id utan owner check (`788-830`, `916-1010`).
- **Impact:** användbar endast bakom betrodd single-tenant host/edge. Inte säkert API-kontrakt för publik fleranvändardrift.
- **Confidence:** HIGH.

## API-002 — LOW — README är ofullständig som API-referens

- **Evidence:** README listar inte `/v1/stats`, `/v1/agents`, `/v1/contract`, list/completeness-rutter, DELETE-rutter eller `/v1/calendar` alias; rutter finns i `src/api/server.ts:740-1144`.
- **Impact:** integratörer kan missa etablerade features eller anta fel kontrakt.
- **Confidence:** HIGH.
- **Action:** publicera OpenAPI eller maskinläsbar route/schema-spec; generera README-tabell från den.

## Rekommendation

Innan extern konsumtion: sätt explicit API-versioning/deprecation policy, OpenAPI schemas, standardized problem responses, pagination/filter bounds, per-principal authz/rate limits och audit metadata för write/dispatch.
