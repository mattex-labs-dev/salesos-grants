# 07 — Database and persistence audit

## Status

**NOT APPLICABLE för relationell databas/migrationer.** Repositoryt saknar SQL/ORM/schema/migrations. Den faktiska persistensen är filen `data/runtime/state.json` (gitignored) eller `SALESOS_GRANTS_RUNTIME_DIR`.

## Faktisk modell

| Data | Lagring | Integritetsmekanismer | Status |
|---|---|---|---|
| Grant catalog | `data/grants/*.json`, read-only vid runtime | strukturell validering, unika grant-id, datum/URL/currency/timezone checks | IMPLEMENTED |
| Seed companies | `data/companies/*.json` | typed shape, malformed JSON and duplicate identity validation; no migrations | IMPLEMENTED för fixtures |
| Runtime companies | `state.json.companies[]` | non-empty ids, `id/name/country` vid state validation | PARTIAL |
| Applications | `state.json.applications[]` | unique id + unique `companyId + grantId`; status/lang/checklist validation | IMPLEMENTED |
| Webhooks | `state.json.webhooks[]` | id/url/threshold type and absolute http(s) URL validation | IMPLEMENTED at API and persistence boundaries |
| Dispatch log | `state.json.dispatchLog[]` | bounded 2,000 entries, dedup keys | IMPLEMENTED som dedupcache, inte audit trail |

## Hållbarhet och race conditions

**Styrkor**

- `atomicWrite()` använder unik tempfil, `0600`, fsync och rename (`src/persist.ts:306-326`); runtime-katalogen säkras till `0700` före varje skrivning.
- Föregående validerade primärversion skrivs till `.bak` före ny primär (`500-525`).
- Runtime-lås skyddar lokal read-modify-write och hanterar död process (`415-497`).
- Tester verifierar corrupt-state, recovery, samtidiga child-process upserts och överlappande API-patchar; de passerade i auditmatrisen.

**Begränsningar**

- Låset är en lokal filmekanism; det är inte ett distribuerat lock och säkrar inte flera pods/hosts med olika volumes.
- Hela state-dokumentet läses/sparas på varje operation (`listCompanies` och CRUD), utan storleksgräns/pagination/index.
- `.bak` är endast samma lokala filesystem; det finns ingen off-host backup, retention eller restore-runbook som körs automatiskt.
- Ingen tenant/foreign-key/cascade/audit trail finns.
- DELETE tar bort application/webhook permanent; ingen soft delete eller actor/time audit finns.

## Migration drift

| Kontroll | Resultat |
|---|---|
| Migrations | MISSING — inga migrationsfiler eller migration framework hittades. |
| DB modeller utan migration | NOT APPLICABLE; TypeScript interfaces är inte DB-modeller. |
| Migrationer utan modell | NOT APPLICABLE. |
| SQL index/N+1 | NOT APPLICABLE; ingen SQL. Filscan kan dock bli O(n) och blockera event loop. |
| Referential integrity | PARTIAL: application POST verifierar company/grant, men runtime-state validator verifierar inte att company/grant fortfarande existerar. |

## DATA-001 — MEDIUM — Lokal JSON-runtime är inte en production data platform

- **File/functions:** `src/persist.ts:281-285`, `500-525`, `595-635`, `681-723`; deploymentrunbook säger explicit att state är local demo store.
- **Observed behavior:** state lagras på lokal disk och CRUD saknar tenant, audit, soft-delete, externally managed backups och multi-instance strategy.
- **Impact:** dataförlust/drift vid host/volume-fel, data drift mot SalesOS, ingen compliance-/retentionhantering och unsafe horizontal scaling.
- **Risk / effort:** MEDIUM / HIGH.
- **Confidence:** HIGH.
- **Action:** besluta system of record. För prod: host-owned DB/CRM genom stateless adapter eller en dedikerad persistence-port med migrations, tenant key, encryption/backup/restore och audit.

## DATA-002 — INFO — Katalogfärskhet fungerar men stängda rader finns med avsikt

- **Evidence:** runtime `GET /v1/freshness?days=90&now=2026-09-21T00:00:00Z` gav 22 grants, 19 healthy, 3 closed, 1 dead, 0 stale. Katalogposternas `checkedOn` är 2026-09-04 till 2026-09-08.
- **Impact:** ingen migration/data integrity-defekt; policy HD-016 behåller stängda historiska poster och matchmotorn sorterar dem sist.
- **Confidence:** HIGH.

## Rekommenderad modell

1. Katalog: behåll JSON som versionerad referensdata tills ett tydligt editor/workflow krävs.
2. Kund-/pipeline-/webhookdata: låt SalesOS äga den, eller gör en separat datatjänst med tenant-id, schema och migrations.
3. Dispatch dedup: använd durable idempotency keys med retention och audit metadata i samma system som jobbkön.
