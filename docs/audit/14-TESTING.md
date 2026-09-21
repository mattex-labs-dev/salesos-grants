# 14 — Testing audit

## Körda tester

| Kommando | Resultat | Klassning |
|---|---|---|
| `npm ci --no-audit --no-fund` | lyckades; 3 dev packages installerades | RUNTIME VERIFIED |
| `npm run build` | lyckades | RUNTIME VERIFIED |
| `TZ=UTC npm test` | **281 pass, 0 fail, 0 skipped, 0 todo** | RUNTIME VERIFIED |
| `scripts/ci-local.sh --keep-logs 1` | Node 20/22 × tre TZ: 6/6 pass, varje jobb 281/0/0 och en smoke marker | RUNTIME VERIFIED |
| `npm audit` (prod + full) | 0 vulnerabilities | RUNTIME VERIFIED |
| Lokal HTTP smoke | health/auth/grants/webhook block/static/freshness verifierat | RUNTIME VERIFIED |

Sammanlagt antal körda testfall i CI-matrisen är **1,686 passes** (281 × 6). Detta är inte code coverage.

## Teststruktur

| Område | Testfiler/exempel | Bedömning |
|---|---|---|
| API/input errors | `api.test.mjs` | Stark |
| Match/rules/currency | `match`, `currency`, `catalog-validation` | Stark |
| Timezones/ICS | `deadlines`, `ics` + TZ matrix | Stark |
| Runtime corruption/concurrency | `persist.test.mjs` | Stark för lokal fil |
| Webhook/policy/dispatch | `dispatch`, `webhook-policy` | Stark kodnivå |
| Console auth/empty/CSP | `console-*` | Bra JS/harness-nivå |
| Host adapter/contract | `host-adapter`, `contract`, `capabilities` | Bra |
| CLI | `cli.test.mjs` | Bra |
| Provider wrapper | `opencode-go.test.mjs` | Mockad transport |

## TEST-001 — MEDIUM — Ingen coverage-mätning och flera production boundaries är otestade

- **Evidence:** ingen coverage config/report hittades; `package.json` har endast `node --test`; inga browser E2E, Docker/proxy, real CRM, real webhook receiver eller real OpenCode test finns.
- **Impact:** 281 gröna enhet-/API-tester ger god regressionssignal för kärnan men inte bevis för deploy/auth/tenant/egress-egenskaper i production.
- **Risk / effort:** MEDIUM / MEDIUM.
- **Confidence:** HIGH.
- **Action:** mät coverage först (utan target gaming). Lägg därefter små relevanta integrationstester för authenticated edge, proxy headers/CORS, public production profile, webhook egress och host adapter consumer contract.

## Kritiska områden med nuvarande täckning

| Område | Nuvarande status | Gap |
|---|---|---|
| Auth | API-key accept/reject testas | Ingen identity/RBAC/tenantmodell att testa |
| Permissions | MISSING | Måste byggas före tests |
| Payments/billing | NOT APPLICABLE | Ingen funktion |
| Migrations | NOT APPLICABLE | Ingen DB idag |
| Integration | Adapter/policy har unit tests | Ingen live host/provider |
| AI actions | Transport testas | Inga budgets/tool approvals/schemas |
| Delete | API testad | Ingen actor/audit/role guard |
| Accessibility | DOM policy/markup testas | Ingen axe/manual browser test |

## Testrekommendation

Prioritera **inte** fler snapshots eller syntetisk coverage. När Phase 0 beslutats, skriv acceptance tests som bevisar: (a) public start vägrar osäker config, (b) tenant A kan aldrig läsa/skriva tenant B, (c) webhook kan inte nå private/rebound host, (d) dispatch kan inte blockera request path, och (e) recovery/backup kan återställas i vald production storage.
