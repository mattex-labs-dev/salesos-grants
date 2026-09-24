# 06 — Authentication and permissions

## Inventering

| Entitet | Implementering | Status |
|---|---|---|
| Users | Ingen usermodell | MISSING |
| Roles/permissions | Ingen RBAC/ABAC/policy-engine | MISSING |
| Teams/organizations/tenants | Ingen datamodell eller request context | MISSING |
| Admins/service accounts | Ingen separat modell | MISSING |
| API keys | En valfri delad processhemlighet `SALESOS_GRANTS_API_KEY` i `x-api-key` | PARTIAL |
| Sessions | Browser lagrar API-nyckeln i `sessionStorage` som default, valfritt `localStorage` | PARTIAL |
| OAuth/JWT | Ingen | MISSING |
| API key rotation/revocation | Endast ändra processenv/restart; ingen key-id/expiry | MISSING |

## Faktiskt authflöde

1. `resolveServerConfig()` läser `SALESOS_GRANTS_API_KEY` (`src/api/server.ts:192-212`).
2. Endast om värdet finns skyddas `/v1/*`; `/` och `/health` är öppna (`661-669`, `692-737`).
3. Alla skyddade routes accepterar samma nyckel; det finns ingen identitet efter jämförelsen.
4. Konsolen läser öppet `/health`, frågar efter nyckeln vid 401 och skickar den i header. Den lagrar den i session storage eller, med ”remember”, local storage (`web/app.js:157-197`, `247-283`).

## Authorization per resursslag

| Resurs/side effect | Server-side ownership/role check | Resultat |
|---|---|---|
| `GET /v1/companies`, `/:id` | Nej | valfri global API key ger tillgång till alla profiler |
| `POST/PUT /v1/companies` | Nej | samma nyckel får skapa/ändra vilken ID-rad som helst |
| Applications CRUD | Nej | ingen company/tenant ownership på application-id eller companyId |
| Webhooks CRUD | Nej | ingen creator-/tenantägare och URL:er returneras till alla key holders |
| Dispatch `dryRun:false` | Nej (förutom host-mode capability) | samma nyckel kan trigga externt side effect i standalone |
| Inline match/draft | Nej, men caller lämnar profil | kan undvika state read men inget caller identity finns |
| Host adapter | Host äger authz utanför modulen | rimligt för en stateless library boundary |

## AUTH-001 — HIGH — Ingen per-user authorization, tenantisolering eller spårbar principal

- **File/functions:** `src/api/server.ts:661-669` (global, optional key guard), `788-830` (company by route id), `916-1010` (application CRUD), `1013-1133` (webhooks/dispatch).
- **Observed behavior:** när nyckeln är konfigurerad verifieras endast att caller känner till en delad secret. När den inte är konfigurerad finns ingen auth alls. Inget `userId`, `organizationId`, `tenantId`, role eller ownership lagras/valideras.
- **Impact:** systemet får inte användas som fleranvändar- eller flerklientprodukt. En innehavare av nyckeln kan läsa, ändra och radera alla lokala poster och göra side effects; revocation kan inte göras per person.
- **Risk / effort:** HIGH / HIGH (kräver produktbeslut och host identity integration).
- **Confidence:** HIGH.

## AUTH-002 — MEDIUM — Cross-company scorecalibration saknade scope — RESOLVED 2026-09-24

- **Fix:** `/v1/match`, `/v1/compare`, orchestration och `src/agents.ts` filtrerar applications på den begärda `company.id` innan `learnWeights()` körs.
- **Evidence:** `AUTH-002` regressions i `test/api.test.mjs` och `test/strategy.test.mjs` visar att ett annat företags `awarded`-rad inte påverkar matchningen.
- **Remaining:** shared API-key auth, tenant ownership, per-user permissions och actor audit trail är fortfarande saknade enligt AUTH-001 och ska inte lösas genom ytterligare lokal heuristik.

## Godkänd nuvarande användning

- Lokal checkout/demo med syntetiska profiler.
- Intern loopback-sidecar där en betrodd host står för user authz och skickar inline profil till host-adaptern.

## Inte godkänd utan nytt arbete

- Publik konsol för flera användare/kunder.
- Direkt CRM-system-of-record via JSON-state.
- Per-person audit/revocation, delegation eller adminflöden.

## Rekommenderad målmodell

- Låt SalesOS/identity provider autentisera användaren.
- Passera en verifierad principal (`tenantId`, `userId`, roles/scopes) till en separat service boundary.
- Använd server-side resource-to-tenant checks på varje stateful route.
- Dela read/write/dispatch scopes; destructive och externa actions ska ha explicit permission och audit log.
- Behåll grants-engine/host-adapter utan auth eftersom den tar host-owned inline data; lägg auth i host/service-lagret.
