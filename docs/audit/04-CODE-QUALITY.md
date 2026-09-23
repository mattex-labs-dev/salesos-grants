# 04 — Code quality audit

## Sökresultat

Sökning omfattade `src`, `web`, `test`, scripts och aktuella docs efter `TODO|FIXME|HACK|XXX|TEMP|WIP|NOT IMPLEMENTED|pass|raise NotImplementedError|console.log|debugger|mock|placeholder|stub`.

- Inga produktions-`TODO`/`FIXME`/`HACK`/`debugger` hittades.
- `console.log` finns i `src/cli.ts` och `test/smoke.test.mjs`; detta är korrekt för CLI/test, inte debugspill.
- `placeholder` i draft/UI är avsiktliga formulär-/utkasttexter.
- Historiska TODO-referenser finns i `docs/STATUS.md` och tests, men inte som oavslutad kodmarkering.

## Positiva kvalitetskontroller

| Område | Evidens | Bedömning |
|---|---|---|
| Strict TS | `strict: true`, declarations, Node16 resolution. | IMPLEMENTED |
| Boundary validation | `validateGrant`, `validateProfileShape`, body-size/JSON checks. | IMPLEMENTED |
| Error behaviour | Explicit 400/401/404/413; 5xx loggas strukturerat med request-id. | IMPLEMENTED |
| Data racehantering | JSON-state har atomisk write/backup/låsning och överlappstester. | IMPLEMENTED för lokal fil |
| Input/output XSS | SPA använder `esc()` före dynamisk `innerHTML`; CSP förbjuder inline script. | IMPLEMENTED, statiskt granskat |
| Path traversal | `resolveStatic` normaliserar/avvisar path utanför web root. | IMPLEMENTED |
| Testbarhet | Rena engines och injicerbar webhook resolver/fetch. | IMPLEMENTED |

## Refactoringkandidater

| Klassning | Komponent | Evidens | Rekommendation |
|---|---|---|---|
| KEEP | `src/engine/*` | Tydliga små domänmoduler; vältestade. | Refaktorera inte kosmetiskt. |
| KEEP | `src/persist.ts` | Stor (~26.7 kB) men sammanhållen för state/locking/recovery och starkt testad. | Dela först när en riktig persistence-port införs. |
| MERGE/CONSOLIDATE | `src/api/server.ts` | ~50 kB, routing, config, auth, static, health och webhook-policy i en handler. | Bryt ut route registration/policies när auth/tenantmodell byggs; undvik nuvarande ad-hoc tillväxt. |
| DEPRECATE i prod | Direkt API-CRUD mot JSON-state | Standalone default fortsätter skriva/dispatcha; host adapter vill vara stateless. | Gör demo-surface explicit och separera från prod-host API. |
| KEEP | Capability parsing | En gemensam default-off parser för host flags/policy. | Återanvänd för kommande feature flags. |

## Konkreta kvalitet-/integritetsfindingar

### AUTH-002 — MEDIUM — Globala scorevikter blandar företagsutfall

- **File/function:** `src/api/server.ts:840-855`, `887-897`, `1098-1103`; `src/agents.ts:192-199`; `src/engine/outcomes.ts:10-35`.
- **Observed behavior:** varje match/orchestration skickar hela `listApplications()` till `learnWeights()`. Funktionen tar inte `companyId` och lägger awarded/rejected boosts på grant/tagg för alla företag.
- **Impact:** ett företags pipelineutfall kan ändra ett annat företags ranking. Detta är både semantiskt fel för individanpassning och en indirekt cross-tenant-signal om JSON-state används för flera kunder.
- **Confidence:** HIGH.
- **Åtgärd:** låt hosten ge explicit, tenant-/company-scoped calibration eller ta bort adaptiv viktning ur shared local state tills governance finns.

### PERF-001 — MEDIUM — Synkron fil-I/O och sekventiell utgående dispatch

- **File/function:** `src/persist.ts:595-604` läser seeds + runtime för varje company lookup; `src/api/server.ts:840-1109` gör flera sådana reads per request; `src/engine/dispatch.ts:101-176` använder `for...of` och kan vänta upp till tre 5s-försök per hook.
- **Observed behavior:** ingen benchmark visade incident, men event loop blockeras av `fs.*Sync` och webhookarbete sker i requestens kritiska väg utan queue/concurrencygräns.
- **Impact:** potentiell hög latency/timeout vid växande state eller många/trasiga hooks.
- **Confidence:** HIGH för kodvägen, MEDIUM för faktisk belastningsrisk.
- **Åtgärd:** mät först; flytta prod-state till adapter/DB och dispatch till jobbkö med bounded concurrency.

### CODE-001 — LOW — Servermodulen har för många ansvar

- **File:** `src/api/server.ts` (50,444 bytes).
- **Observed behavior:** route parsing, CORS/CSP, auth, body parsing, catalog reload, runtime CRUD, errors och presentation bor i samma modul.
- **Impact:** förändringar i auth/tenant/deploy riskerar stora diffar och svår testöverblick.
- **Confidence:** HIGH.
- **Åtgärd:** inte en kosmetisk nu-refaktorering. Splitta först tillsammans med Phase 0–3:s säkerhets- och persistencearbete.
