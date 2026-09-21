# Executive summary — SalesOS Grants

- **Auditdatum:** 2026-09-21
- **Granskad commit:** `558fb971667d6f7a9a3bb4e74fbe28b55a428440`
- **Gren:** `arena/01a0c162-salesos-grants`
- **Verifieringsnivå:** statisk kodgranskning, lokalt bygg/test-matris, lokal HTTP-smoke. Ingen verklig public deployment, CRM, webhookmottagare eller AI-provider kördes.
- **Bedömning:** **PRE-PRODUCTION / deterministic engine ready; inte produktionsklar som publik fleranvändartjänst.**

## Vad repositoryt faktiskt gör

`@salesos/grants` är ett TypeScript/Node-bibliotek, CLI och HTTP-tjänst för en kuraterad nordisk bidragskatalog, regelbaserad behörighetsmatchning, deterministiska ansökningsutkast, deadline-/ICS-rapportering samt en enkel lokal pipeline. En checkout innehåller dessutom en statisk SV/EN-agentkonsol med sju namngivna, men i praktiken deterministiska, vyer. Det finns en valfri OpenCode Go-klient som **inte** används av matchningen eller konsolen.

## Verifierat fungerande

| Område | Verifierad observation | Status |
|---|---|---|
| Build och typning | `npm ci` och `npm run build` lyckades med Node 22.22.3. | IMPLEMENTED / RUNTIME VERIFIED |
| Tests | Lokal CI-matris Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland: **6/6 jobb PASS**, **281 pass, 0 fail, 0 skipped** i varje jobb och identiska TAP-resultat. | IMPLEMENTED / RUNTIME VERIFIED |
| Katalog/regelverk | 22 katalogposter (16 SE/EU, 1 DK, 2 FI, 3 NO); strukturell validering, landsmängder, valuta- och tidszonsregler finns. | IMPLEMENTED |
| Kärnflöden | Matchning, utkast, strategi, de-minimis, kalender och freshness har API-/unit-tester. | IMPLEMENTED |
| Lokal hållbarhet | JSON-state valideras, skrivs atomiskt med backup och lokal låsning; konkurrenstester finns. | IMPLEMENTED för single-host-local state |
| Bas-säkerhet | Body-limit, profil- och katalogvalidering, CSP, anti-path-traversal, request-id och API-nyckejämförelse finns. | IMPLEMENTED |
| Hostgräns | Typat, stateless adapterkontrakt och default-off capabilities finns. Ingen faktisk CRM-koppling finns. | PARTIAL |

## Vad som inte fungerar eller inte är färdigt

1. **GitHub Actions ger ingen fungerande extern CI-signal.** Senaste `main`-runnen 2026-09-20 (`35523505676`) misslyckades efter 2–3 sekunder; alla sex jobb har `steps: []`. Detta är ett verkligt release-/governance-blocker även om lokala tester är gröna. Se **CI-001**.
2. **Publik drift är inte säkrad av säkra koddefaults.** API-nyckel är frivillig, CORS är `*`, runtime-skrivningar och live-dispatch är möjliga i standalone-läge och webhook-IP-policy är default `off`. En felkonfigurerad publik bindning öppnar data och side effects. Se **SEC-001**, **SEC-002**.
3. **Det finns ingen användaridentitet, RBAC, organisation eller tenantgräns.** En gemensam valfri API-nyckel är enda skyddet för alla `/v1/*`-operationer; route-parametrar läser/ändrar valfritt company/application-id utan ownership-kontroll. Se **AUTH-001**.
4. **Det finns ingen produktionspersistence eller deploymentimplementation.** State är en lokal JSON-fil och repositoryt saknar DB, migrationer, Docker, IaC, worker/queue, backup-jobb och operativ övervakning. Se **DATA-001**, **INFRA-001**.
5. **Bevakning är inte en schemalagd tjänst.** Deadline-dispatch sker bara när en klient anropar endpointen; den är inte en queue/worker/cron-funktion. Se **PROD-001**.
6. **AI-lagret är bara en tunn providertransport.** Det saknar timeout, retry-policy, token-/kostnadsbudget, schema, redaction och användningsflöde. Se **AI-001**.

## Största risker

| Prioritet | Risk | Varför den blockerar produktion |
|---|---|---|
| 1 | **SEC-001 / AUTH-001** | Publik drift med en felaktig eller saknad env-variabel kan exponera/ändra alla lokala kundprofiler och pipelineposter. Delad nyckel kan inte ge minst privilegium eller spårbar användare. |
| 2 | **SEC-002 / SEC-003** | Webhookregistrering och dispatch kan göra utgående requests. Skyddet är opt-in och DNS-rebinding kvarstår även när IP-policy aktiveras. |
| 3 | **CI-001** | Hostad pipeline är trasig; branch protection/checks kan inte baseras på verkligt körd kod. |
| 4 | **INFRA-001 / DATA-001** | Ingen reproducerbar prodmiljö eller flerinstans-säker statehantering finns. |
| 5 | **AUTH-002** | Utfall från alla företag används för att vikta ett enskilt företags matchning i standalone-state. |

## Teknisk skuld och dubbelarbete

- **Arkitekturell skuld:** samma modul är både stateless grants-engine och stateful demo-CRM/API. Default standalone-läge tillåter skrivning/dispatch, medan host-adaptern uttryckligen vill hålla SalesOS som system of record (`src/api/server.ts:510-528`, `src/host/adapter.ts`).
- **Dubbel/förvirrande produktyta:** sju ”agenter” är presentation/orchestrering över samma synkrona regelmotor, inte separata agentprocesser. Behåll dem som UI-koncept men marknadsför dem inte som autonoma AI-agenter.
- **Dokumentationsskuld:** `README.md` saknar flera existerande endpointar; `BLOCKERS.md` beskriver två aktiva remote branches som inte längre återfinns i `git ls-remote --heads origin`. Se **API-002**, **DOC-001**.
- **Inte onödigt:** den strikta katalog-/profilvalideringen, fail-closed matchsemantik, tidszonstester och atomiskt runtime-state bör lämnas orörda.

## Återanvändning

Återanvänd i en SalesOS-host före ny implementation:

1. `src/host/adapter.ts` och `src/host/contract.ts` för stateless match/draft/reminder/strategy.
2. `src/engine/*`, `src/catalog.ts`, `src/profile.ts` som den deterministiska domänkärnan.
3. Capability-vokabuläret i `src/capabilities.ts`, men **inte** den lokala JSON-runtimen som system of record.

Gemensamma komponenter i andra repositories kunde inte verifieras eftersom endast detta repository fanns tillgängligt. Se `18-CROSS-REPO-REUSE.md`.

## Rekommenderad utvecklingsordning

1. **Phase 0:** stäng publik exponering som default, välj autentisering/tenantmodell, aktivera/förstärk webhook-egress och åtgärda hostad CI.
2. **Phase 1:** besluta system of record; ersätt eller isolera JSON-runtimen och bygg schemalagd delivery i en host-/queue-miljö.
3. **Phase 2:** slutför dokumenterat API-kontrakt, alerting/audit logs, rate limits och public deployment-verifiering.
4. **Phase 3–7:** konsolidera runtime/adapter, höj testnivån, mät prestanda och förbättra UX/AI först efter att säker datahantering finns.

Full prioritering och acceptanskriterier finns i `20-IMPLEMENTATION-PLAN.md`; alla findings finns i `19-RISK-REGISTER.md`.
