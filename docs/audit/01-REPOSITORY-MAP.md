# 01 — Repository map

## Syfte och domän

| Fält | Observation | Status / evidens |
|---|---|---|
| Produkt | Bidragskatalog, företagsmatchning och ansökningsunderlag för SalesOS, svenska/engelska. | IMPLEMENTED — `README.md:1-23`, `src/types.ts` |
| Distribution | npm-bibliotek, CLI och HTTP-server; konsol endast från full checkout eller explicit web-dir. | IMPLEMENTED — `package.json:7-24`, `package.json:12-17` |
| Runtime | Node CommonJS, TypeScript compile till ignorerade `lib/`. Node >=20.11, CI Node 20/22. | IMPLEMENTED — `package.json:6-40`, `.nvmrc` |
| Domändata | 22 JSON-katalogposter och tre syntetiska företagsprofiler. | IMPLEMENTED — `data/grants/*.json`, `data/companies/*.json`; auditräkning 2026-09-21 |

## Kataloger och ansvar

| Katalog/fil | Ansvar | Klassning |
|---|---|---|
| `src/engine/` | Ren domänlogik: matchning, deadlines, ICS, de-minimis, strategi, freshness, dispatch och webhook-policy. | IMPLEMENTED |
| `src/application/draft.ts` | Deterministiskt Markdown-underlag. | IMPLEMENTED |
| `src/api/` | Node `http` API, statisk filserver och in-memory metrics. | IMPLEMENTED |
| `src/host/` | Versionerat stateless host-adapterkontrakt. | PARTIAL — inget live-CRM |
| `src/ai/opencode-go.ts` | Valfri OpenCode Go HTTP-transport. | PARTIAL — ej kopplad till produktflöde |
| `src/persist.ts` | Lokal JSON-state, backup, fil-lås och CRUD för företag/applikationer/webhooks. | IMPLEMENTED som demo/single-host; inte production DB |
| `src/catalog.ts`, `src/profile.ts`, `src/types.ts` | Data-loader/validator, boundary validation och domäntyper. | IMPLEMENTED |
| `src/cli.ts` | CLI: list/show/match/draft/briefing/strategy/calendar/reminders/freshness/host-contract/server. | IMPLEMENTED |
| `web/` | Byggstegsfri SPA, CSS och lokala mediafiler. | IMPLEMENTED i checkout; EXCLUDED från npm-tarball |
| `data/grants/` | Kuraterad katalog; 37 käll-URL:er. | IMPLEMENTED; extern faktagranskning ej gjord i denna audit |
| `data/companies/` | Syntetiska fixtures/seeds. Privata profiler ska ligga under ignorerade `private/`. | IMPLEMENTED |
| `test/` | Node test: API, persistence, console, policy, contract, engine och smoke. | IMPLEMENTED |
| `docs/` | Arkitektur, modell, beslut, deploymentrunbook, status och arkiv. | IMPLEMENTED men delvis STALE |
| `branding/` | Brand guide/tokens/logotyper/ikoner. | IMPLEMENTED; konsolen använder annan färgpalett |
| `.github/workflows/ci.yml` | Matrix build/test/CLI smoke. | IMPLEMENTED YAML; BROKEN som hostad körning |
| `scripts/ci-local.sh` | Lokal ersättning för CI-matris. | IMPLEMENTED |

## Kartlagda systemdelar

| Område | Finns? | Implementering |
|---|---:|---|
| Backend/API | Ja | Node `http`; ingen Express/Fastify eller DB-driver. |
| Frontend | Ja | Vanilla JS SPA i `web/app.js`; ingen React/Vue/build pipeline. |
| Workers/queues | Nej | MISSING. Dispatch kör i HTTP-requesten. |
| CLI | Ja | `src/cli.ts`, bin `salesos-grants`. |
| Databas/migrationer | Nej | NOT APPLICABLE som implementation; lokal JSON-state ersätter DB. |
| Auth | Delvis | Valfri global `x-api-key`, ingen användare/session/roll. |
| Permissions/RBAC | Nej | MISSING. |
| Cron/schemaläggning | Nej | MISSING. |
| Webhooks | Ja | Prenumerationer i JSON-state, preview/sändning med retry/idempotens. |
| AI/LLM | Delvis | Direkt OpenCode Go-wrapper, caller-invoked. |
| Observability | Delvis | JSON-felloggar, request-id, `/health`, in-memory metrics. |
| Docker/Kubernetes/Terraform | Nej | MISSING. |
| CI/CD | Delvis | CI-definition finns, GitHub-runnern fungerar inte. |
| Secrets/config | Ja | Processenv; `.env*` ignoreras; ingen committed env-exempel-fil. |

## Genererade, legacy och experimentella delar

- `lib/`, `node_modules/`, `.ci-local/`, runtime JSON och `.env*` är ignorerade. `lib/` genererades under audit men är inte Git-tracked.
- `docs/archive/completed/` och `docs/ai-development/archives/` är historiska artefakter; de ska inte användas som aktuell instruktion.
- OpenCode Go, host adapter, runtime write/live-dispatch capabilities är experimentella/reserverade integrationsytor, inte en färdig SalesOS-integration.
- Ingen uppenbar död TypeScript-modul hittades i imports/exports. `emptyWeights()` är exporterad från `src/engine/outcomes.ts` men inte återexporterad från `src/index.ts`; detta är inte en runtime-defekt.

## Repository hygiene

- `.gitignore` täcker `node_modules`, `lib`, loggar, `.env*`, coverage, lokal CI, privata profiler och runtime-state (`.gitignore:1-13`).
- Ingen `.env`, nyckel eller privat profil var tracked vid auditens secretscan.
- Största tracked binärer: `web/assets/logo.png` 1.36 MB och `agent-mark.png` 0.85 MB; totalt repository ca 8.3 MB på disk. De är rimliga men asset-provenance/licenser är inte dokumenterade.
- npm-tarballen (`npm pack --dry-run`) har 69 filer, ca 432.6 kB unpacked; den exkluderar `web/`, tests, docs och companies enligt avsikt.
