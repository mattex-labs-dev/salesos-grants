# Current State — `salesos-grants`

Checked at: 2026-09-09
Base SHA: `6d77c8e813875f6fc5dbe063d85cc1f5182893c9`
Local verification: `npm ci` (0 vulnerabilities) + `tsc` build clean; `npm test` → **141 pass / 0 fail / 0 todo** + 1 smoke marker (22 grants) under UTC, Europe/Stockholm and Pacific/Auckland; `npm pack --dry-run` → 53 files, 78.7 kB, no `web/`/`docs/`/`test/`/`src/`/`data/companies` leaks.
Repo classification: **ACTIVE_PRODUCT** (standalone module) with roles **DOMAIN_PRODUCT** (grant matching engine), **SERVICE** (HTTP/CLI), **STANDALONE_MODULE** (npm/git library), plus an **AGENT** console concept that is currently deterministic (no LLM runtime).

## 1. Runtime

```yaml
languages: [TypeScript]
frameworks: [vanilla Node.js node:http, vanilla SPA (no build)]
package_managers: [npm]
databases: [none]
queues: [none]
caches: [none]
storage: [local JSON files: data/grants/*.json, data/companies/*.json, data/runtime/state.json (gitignored)]
ai_providers: [none]
deployment: [none in repo; standalone loopback HTTP sidecar only]
ci_cd: [.github/workflows/ci.yml (Node 20/22 × UTC/Stockholm/Auckland), currently failing at GitHub job-launch (BL-014)]
```

## 2. Frontend

```yaml
apps: [web/ agent console]
routes: [hash-router: #/ #/catalog #/match #/draft #/strategy #/watch #/pipeline]
shell: [single SPA, no build]
navigation: [sidebar in app.js]
design_system: [custom CSS in web/styles.css, 2 UI brand fonts (Fraunces/Outfit), no component library]
auth: [none in browser; API-key for /v1/* only]
tenant: [none]
permissions: [none]
entitlements: [none]
state: [client-side app state + server /v1/companies + /v1/applications endpoints]
search: [free-text q on /v1/grants and console filtering]
notifications: [UI reminders; webhook dispatch is preview-only by default]
ai: [none — deterministic domain roles only]
responsive: [CSS media queries present]
pwa: [no]
desktop: [no]
```

## 3. Backend

```yaml
api: [Node http /v1 API, ~613-line server.ts]
workers: [none; server synchronous, webhook dispatch uses fetch to arbitrary URL]
jobs: [none]
events: [none; local runtime writes only]
webhooks: [/v1/webhooks CRUD; /v1/reminders/dispatch dry-run by default]
agents: [7 deterministic personas: overview, catalog, match, draft, strategy, watch, pipeline]
auth: [optional shared SALESOS_GRANTS_API_KEY on /v1/*]
authorization: [none; no tenant/per-object authz]
audit: [no structured audit log; only git history and runtime file]
persistence: [data/runtime/state.json v1; validated, locked, fsync + atomic rename + .bak recovery]
```

## 4. Data

```yaml
primary_entities: [Grant, CompanyProfile, MatchResult, ApplicationRecord, WebhookSubscription, RuntimeState]
ownership: [salesos-grants owns catalog/rules/drafts/runtime in demo mode; SalesOS host is not wired (HD-014 OPEN)]
pii: [no real customer PII in tracked files; gitignored data/companies/private/ reserved]
sensitive_data: [de minimis/aid state is profile-derived, no credentials]
retention: [no explicit production retention policy; local runtime only]
deletion: [deleteApplication available; no HR/retention policy]
provenance: [Grant.sources[] + Grant.checkedOn; fail-closed unknown semantics]
catalog: [22 rows: 16 SE/EU in 2026.json + 6 Nordic in dk-2026.json/no-2026.json/fi-2026.json]
```

## 5. Dependency completeness

```yaml
package.json: present
package-lock.json: present (lockfileVersion 3)
runtime_dependencies: [] (zero runtime deps)
dev_dependencies: [@types/node ^26.4.1, typescript ^5.5.0]
local_path_dependencies: none
git_dependencies: none
workspace_packages: none
vendor_sdks: none
missing_packages: none
runtime_version_mismatches: none (node 22.22.3); engines requirement >=20.11
```

## 6. Environment completeness

There is **no `.env.example` or `.env.template`**. Environment variables read by source:

| Variable | Status | Notes |
|---|---|---|
| `PORT` | OPTIONAL | server port (default 3000) |
| `SALESOS_GRANTS_HOST` | OPTIONAL | default `127.0.0.1` |
| `SALESOS_GRANTS_API_KEY` | OPTIONAL | gates `/v1/*` (MISSING in dev = open sidecar) |
| `SALESOS_GRANTS_CORS_ORIGIN` | OPTIONAL | default `*` |
| `SALESOS_GRANTS_DATA_DIR` | OPTIONAL | data directory override |
| `SALESOS_GRANTS_RUNTIME_DIR` | OPTIONAL | runtime state dir override |
| `SALESOS_GRANTS_MAX_BODY_BYTES` | OPTIONAL | default 1 MiB |
| `SALESOS_GRANTS_WEB_DIR` | OPTIONAL | serve `web/` from a separate directory when packaged |

No feature-flag system exists.

## 7. Standards in use / missing

- OpenAPI: **none** (no API schema artifact).
- JSON Schema: **none** (hand-written TypeScript type + validator instead).
- OIDC/OAuth/SCIM/WebAuthn: **none**.
- CloudEvents/AsyncAPI: **none**.
- MCP: **not implemented** (no AI runtime).
- OpenTelemetry: **none**.
- WCAG: partial (lang/labels present; no keyboard/a11y tests).
- CSP: minimal/not explicitly configured in `web/index.html`.

## 8. Deployment / infra

- **No** Dockerfile, compose file, Terraform, CI deployment, systemd unit, reverse-proxy config or production manifest in the repo.
- API default binds `127.0.0.1:3000`; explicit `--host 0.0.0.0` can expose. This is intentionally an internal sidecar (HD-007/HD-008).
- The removed unsafe deploy script was reverted (T-013 / PR #1).

## 9. Known open gates (from repo docs, verified as current)

| Gate | Status |
|---|---|
| HD-014 (SalesOS host/CRM contract for live integration) | OPEN |
| T-032 (outbound webhook security) | BLOCKED by HD-014 |
| T-014 (SalesOS persistence/channel integration) | BLOCKED by HD-014 |
| T-018 (scoring calibration) | BLOCKED by T-014 |
| T-016/T-017 (languages, AI autofill) | BLOCKED by product scope |
| BL-014 (GitHub Actions job launch) | OPEN, delegated to admin |
| BL-003 (required checks) | OPEN, delegated to admin |
