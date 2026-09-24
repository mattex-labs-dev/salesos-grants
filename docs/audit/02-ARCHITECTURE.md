# 02 — Architecture audit

## Faktisk arkitektur

```text
CLI / HTTP API / static SPA / host adapter
                 |
      catalog loader + runtime state (JSON files)
                 |
 deterministic engines: match, deadlines, draft, aid, strategy, freshness
                 |
 optional external effects: webhook fetch() / OpenCode Go fetch()
```

### Systemgränser

| Gräns | Faktiskt beteende | Status |
|---|---|---|
| Kataloggräns | `loadGrants()` läser och validerar `data/grants/*.json`; servern håller senaste giltiga version och laddar om via mtime+storlek. | IMPLEMENTED — `src/catalog.ts:55-75`, `src/api/server.ts:530-578` |
| Företags-/pipelinegräns | Seeds överlagras av lokal `data/runtime/state.json`; CRUD sker via fil-lås. | IMPLEMENTED men SINGLE-HOST / PARTIAL för prod — `src/persist.ts:595-635` |
| Hostgräns | Host-adapter tar inline `CompanyProfile` och undviker state/IO tills katalog laddas. | IMPLEMENTED / PARTIAL — `src/host/adapter.ts` |
| Frontendgräns | SPA använder relativa API-anrop; den ska inte anropa localhost från browsern. | IMPLEMENTED — `web/app.js:247-300` |
| Extern side effect | Webhook-dispatch använder `fetch` med timeout/retry. | IMPLEMENTED men säkerheten är configberoende — `src/engine/dispatch.ts:70-176` |
| LLM-gräns | OpenCode-klienten kan POST:a messages till caller-supplied/default base URL. | PARTIAL — `src/ai/opencode-go.ts:26-56` |

## Dataflöden

1. **Katalog → matchning:** JSON → `validateGrant` → `matchGrants` → rule outcomes/status/score. Synkront och deterministiskt.
2. **Profil → utkast/strategi:** inline profil eller companyId → profilvalidering/runtime lookup → draft/strategy. Synkront.
3. **UI → API:** browser SPA → relative `/v1/*` → JSON/state. API-nyckel sätts i custom header när deploymenten kräver den.
4. **Deadline → webhook:** klient anropar dispatch endpoint → state läser subscriptions/logg → `fetch()` för varje hook → lyckade keys sparas. Ingen kö, cron eller worker.
5. **Host:** en host importerar adapter → skickar eget profilobjekt/pipelineobjekt → återfår domänresultat. Ingen CRM-transport finns.

## Synkront/asynkront och state

| Mekanism | Observation | Status |
|---|---|---|
| HTTP-handler | `async`, men katalog- och runtime-filer läses synkront med `fs.*Sync`. | PARTIAL — skalar inte som DB/worker |
| Runtime mutation | Låst read-modify-write, tempfil `0600`, fsync, backup, atomic rename. | IMPLEMENTED |
| Runtime read | Läser hela JSON-dokumentet; ingen cache/pagination eller flerinstanskoordinering. | PARTIAL |
| Catalog reload | Pollas per request efter intervall; behåller last known good vid valideringsfel. | IMPLEMENTED |
| Webhook retry | 3 försök, 5s timeout/försök, sekventiell loop. | IMPLEMENTED / PARTIAL |
| Metrics | Per process, minnesreservoar på 200 samples/rutt. | IMPLEMENTED / EPHEMERAL |
| Cache | Ingen persistent cache. | NOT APPLICABLE / MISSING för större drift |

## Dokumentation kontra kod

`docs/ARCHITECTURE.md` och README beskriver den deterministiska kärnan, den lokala runtimen och host-adaptergränsen i huvudsak korrekt. Avvikelser:

- README:s API-tabell saknar `/v1/stats`, `/v1/agents`, `/v1/contract`, `GET /v1/companies`, `GET /v1/companies/:id/completeness`, `DELETE`-rutter och kalenderalias. Se **API-002**.
- Dokumentet `BLOCKERS.md` säger att två remote branches fortfarande finns, men 2026-09-21 returnerade `git ls-remote --heads origin` endast `main`. Se **DOC-001**.
- En publik host `grants.salesos.se` dokumenteras men deploymentartefakter och verklig infra finns inte i repositoryt. Se **INFRA-001**.

## Dubbel funktionalitet / disposition

| Kandidat | Klassning | Rekommendation |
|---|---|---|
| Stateless host adapter vs stateful standalone API | MERGE inte nu | KEEP båda men gör adaptern enda prodvägen och markera JSON/API-skrivning som demo/local. |
| `orchestrate()` och separata endpointar | KEEP | Orchestrering är ett bekvämlighetsaggregat; separata endpointar behövs för UI/host. |
| Agentnamn vs engine-moduler | KEEP, men förtydliga | Sju agenter är inte sju autonoma runtimes; skriv ”deterministiska arbetsvyer”. |
| Capability-värden och webhook-policy | KEEP | Samlad konfigurationsparsing i `src/capabilities.ts` minskar drift. |

## Arkitekturella findings

- **AUTH-001 (HIGH):** Det finns ingen server-side tenant/ownership/RBAC-gräns mellan ID-baserade resurser. `GET /v1/companies/:id`, applications och webhooks förlitar sig endast på en valfri global nyckel (`src/api/server.ts:661-669`, `788-830`, `916-1010`).
- **AUTH-002 (MEDIUM, RESOLVED 2026-09-24):** match/orchestration filtrerar nu `listApplications()` på begärt `company.id` före outcome calibration (`src/api/server.ts`, `src/agents.ts`). Ett företags awarded/rejected-historik påverkar inte längre ett annat företags ranking; riktig tenant/RBAC-isolering är fortsatt en separat AUTH-001-gräns.
- **DATA-001 (MEDIUM):** Lokalt fil-state är robust för en process men saknar tenantmodell, retention, restoreprocedur, off-host backup och flerinstanskontrakt.
- **PROD-001 (MEDIUM):** Ingen asynkron schemaläggning/queue finns; deadlines bevakas endast på efterfrågan.
