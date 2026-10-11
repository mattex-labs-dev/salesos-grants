# Utvecklingsplan — `salesos-grants`

> **Dokumentstatus:** AKTUELL
> **Skriven:** 2026-09-27 (historical origin); **scope reviewed:** 2026-10-11 (HD-014 decision dated 2026-10-10)
> **Ersätter som *aktiv* plan:** `docs/audit/20-IMPLEMENTATION-PLAN.md` (fryst ögonblicksbild från audit 2026-09-21).
> Riskidentifierarna (SEC-/AUTH-/DATA-… ) är desamma som i `docs/audit/19-RISK-REGISTER.md`; här är de
> avstämda mot koden som faktiskt ligger i repot i dag.

Planen är ordnad efter produktionsrisk, inte efter hur rolig koden är att skriva. Estimat är relativa:
**S = dagar, M = veckor, L = flera veckor/koordinerad förändring.**

---

## 1. Systemkarta (scope/code review 2026-10-11)

### 1.1 Vad systemet är

En **beroendefri TypeScript-modul** (noll runtime-dependencies) som gör tre saker för svenska/nordiska
SMF: håller en källhänvisad **bidragskatalog**, **matchar** en företagsprofil mot katalogens
behörighetsregler (fail-closed: okänt blir aldrig tyst godkänt), och producerar **ansökningsunderlag**,
deadlines och strategiunderlag. Den levereras i tre skepnader från samma kärna:

```
bibliotek (lib/index.js)   →  värd importerar match/draft/strategy direkt
CLI (lib/cli.js)           →  tio subkommandon, inkl. `server`
HTTP-sidecar + konsol      →  /v1/* API och en SPA utan byggsteg i web/
```

### 1.2 Entrypoints

| Entrypoint | Fil | Not |
|---|---|---|
| Biblioteksexport | `src/index.ts` | Publikt API-kontrakt mot en värd |
| CLI | `src/cli.ts` | `list show match draft briefing strategy reminders calendar freshness host-contract server` |
| HTTP-server | `src/api/server.ts` | `createServer()` / `startServer()`, loopback som default |
| Värdadapter | `src/host/adapter.ts` + `src/host/contract.ts` | Stateless port + versionerat kontrakt med digest |
| Konsol | `web/index.html` + `web/app.js` | Hand-skriven SPA, ingen bundler, CSP utan `unsafe-inline` |

### 1.3 Moduler och ansvar

```
src/
  catalog.ts        katalogladdning + full validering + mtime/size-signatur för omladdning
  types.ts          domänmodell (Grant, CompanyProfile, regler, valutor)
  profile.ts        EN validator för företagsprofil — delas av API, CLI och adapter
  persist.ts        lokal runtime-state (JSON, 0600/0700, atomär skrivning, processägd lockfil)
  agents.ts         orkestrering av de sju agentrollerna
  i18n.ts           sv/en inkl. numerus-kongruens
  timezones.ts      IANA-fönsterzoner (tidszonssäkra deadlines)
  engine/           match, deadlines, reminders, ics, freshness, strategy, aid, briefing,
                    checklist, completeness, geo, outcomes, dispatch, webhook-policy
  api/              server + config, HTTP helpers, route table/OpenAPI, validation, static, metrics
  host/             dormant contract + stateless adapter (T-051; HD-014 keeps it OFF)
  ai/               opencode-go (valfri, provider-only transport)
  capabilities.ts   SALESOS_GRANTS_*_ENABLED — den enda flaggmekanismen, allt OFF som default
```

### 1.4 Dataflöden

```
Katalog:   data/grants/*.json → catalog.loadGrants() (validering) → engine → API/CLI/adapter
           Ändrad fil upptäcks via signatur (mtime+size); ogiltig ändring behåller förra katalogen
           och visas som catalogState:"error" i /health — tjänsten går aldrig ner av en redigering.

Matchning: UI/CLI/värd → profile.requireProfileIdentity() → engine/match (hard/soft-regler,
           geo, valuta) → outcomes-viktning (per företag) → svar → UI-state.

Pipeline:  POST/PATCH /v1/applications → api/validation → persist (lock + atomär skrivning) → /v1/*.

Påminnelser: engine/reminders → previewDispatch → [capability liveDispatch] → webhook-policy
           (IP-klassificering) → dispatch (DNS-pinnad connect, 3 försök, 5 s timeout) →
           dispatchLog (idempotens per hook × bidrag × stängningsdatum).

Auth:      valfri delad nyckel (x-api-key) på /v1/* → capabilities/host-mode-guards → data.
           Ingen per-användaridentitet, ingen tenant — se AUTH-001 nedan.
```

### 1.5 Drift

| Yta | Läge |
|---|---|
| Deployment | `Dockerfile` (multi-stage, non-root, healthcheck) + `compose.production.yml` (loopback-port, named volume) |
| Konfiguration | Endast env; `.env.example` / `.env.production.example`; fail-closed startvalidering vid publik bindning |
| Observability | Strukturerade 5xx-loggrader, `x-request-id`, `/v1/metrics` i minnet, `/health`, `/health/live`, `/health/ready` |
| CI | `.github/workflows/ci.yml`: audit → lint → typecheck → build → test → CLI-smoke, Node 20/22 × 3 tidszoner. Lokal ekvivalent: `scripts/ci-local.sh` |
| Senast verifierat | `npm run verify`: lint/typecheck/build PASS, `npm audit` 0, **336 tester gröna**; `npm run coverage`: 95,35/86,51/93,55; `npm run openapi:check` 30 paths; CI-local Node 20/22 × 3 tidszoner **6/6 PASS** |

---

## 2. Statusavstämning mot riskregistret

### 2.1 Stängt sedan audit 2026-09-21

| Risk | Vad som stängde den |
|---|---|
| SEC-003 (DNS-rebinding) | T-057: godkänd adress pinnas i `http(s).request`, inga redirects |
| AUTH-002 (global inlärning) | T-060/T-062: viktning är företagsskopad i API, agenter och CLI |
| SEC-004 (abuse, appnivå) | Rate limit 600/min per källadress på `/v1/*` med `Retry-After` |
| DOC-001 | T-058: blockerarposterna stämmer mot `git ls-remote` |
| Delar av SEC-001 | T-056: publik bindning/origin vägras utan API-nyckel + exakt HTTPS-CORS + `block-private` |
| Delar av AI-001 | `opencode-go` har timeout, begränsad retry och storleksgränser |
| Delar av PERF-001 | 2026-09-27: transportfel retryas nu inom samma budget; idle-sockets stängs vid SIGTERM |
| Delar av API-002 | 2026-09-27: `/v1/stats` och `/v1/agents` finns nu i README:s ruttabell |
| (nytt, ej i registret) | 2026-09-27: konsolens tysta muteringsfel, CLI:s obefintliga profilgräns, omätta preflights |

### 2.2 Accepterade begränsningar och öppna externa punkter

| Risk | Kvarstår som | Beror på |
|---|---|---|
| **AUTH-001** | Delad driftsnyckel, ingen användare/roll/tenant | Accepterat enbart för betrodda operatörer på den fristående sidotjänsten (HD-014, 2026-10-10); ny Human-beslut krävs före multi-user/tenant |
| **PRIV-001** | Potentiellt känsliga företags-/ansökningsdata i lokal JSON; ingen retention/export/radering | Operatör måste begränsa volymåtkomst och fastställa retention/backup innan verkliga data lagras |
| **DATA-001** | JSON-runtime är single-host; ingen DB/migration eller off-host backup inbyggd | Single-sidecar-filvolym är accepterad av HD-014; off-host backup/restore är infra-/operatörsarbete |
| **INFRA-001** | Ingen versionerad IaC/proxy/TLS/backup/monitoring | `INFRA-TARGET-HOST-VERIFY-001` (agent-infra); inte verifierat här |
| **CI-001** | GitHub-hosted Actions blockeras av billing; workflow använder Human-godkända, isolerade labels `self-hosted, linux, x64` | BL-014/BL-003; första hosted-run och required-check-konfiguration återstår |
| **PROD-001** | Ingen scheduler/worker/kö; real dispatch remains OFF | Deliberately deferred under HD-014; requires a new Human decision before scheduling or delivery |
| **OBS-001** | Metrics är in-memory, ingen tracing, inga alerts, ingen audit-logg | Val av observability-stack om den begränsade driftprofilen behöver det |
| **TEST-001** | Coverage gate finns (senast 95,35/86,51/93,55); verkliga proxy-/host-smoke-tester saknas | External host access/runbook; no CRM integration is in scope |
| **CODE-001** | `src/api/server.ts` är nu 868 rader efter transport-/config-split; handlers remain | No further split without a measured readability/maintenance need |
| **CI-002** | Actions are SHA-pinned; `npm audit` and tracked-file secret scan are gated; no SAST | No code-side blocker identified; hosted execution remains BL-014 |
| **UX-001 / UX-002** | A11y invariants/tests and brand-aligned console are shipped | No open UX gate recorded for the standalone sidecar |
| **DOC-002** | OpenAPI 3.1 generated and served at `/v1/openapi.json` (30 paths) | Response-schema projection from `types.ts` is optional future work, not a missing route contract |

**Slutsats:** alla P0-risker som går att lösa *inne i modulen* är lösta. HD-014 väljer nu en
begränsad standalone-drift; multi-user/tenant, CRM-koppling och live dispatch är inte del av den
valda produkten. Kvar för en faktisk driftsättning är främst externa operatörs-/infra-åtgärder
(proxy/TLS, backup/restore och CI-runner), inte ytterligare auth- eller DB-kod i denna modul.

---

## 3. Planen

### FAS A — Extern drift och framtida utökad produkt (inte del av nuvarande standalone-beslut)

HD-014 valde den begränsade single-sidecar-modellen. A-1/A-2/A-5 nedan är därför **deferred** och får
inte införas utan ett nytt Human-beslut. A-3 (säker värddrift) och A-4 (CI) är externa operatörs-/adminåtgärder.

#### A-1 · Identitet, tenant och RBAC (AUTH-001, API-001, PRIV-001) — **DEFERRED**
- **Status:** inte auktoriserat för nuvarande modell. Den delade nyckeln är accepterad endast för betrodda operatörer; ingen multi-user/tenant-användning.
- **Framtida beställning om beslutet ändras:** namnge identitetsleverantör och system of record, implementera principal/tenant/scopes och objektsnivåkontroll samt auditering/återkallelse.
- **Beroende:** ett nytt Human-beslut och verifierad värd-/identitetskontrakt.
- **Acceptans:** tenant A kan inte lista/läsa/matcha/mutera B ens med gissade id:n; scopes testade;
  audit-rad med actor + tenant + `x-request-id`; återkallelse av behörighet fungerar.
- **Förberedelse som redan finns:** `src/host/contract.ts` + `src/host/adapter.ts` + `capabilities.ts`
  (allt OFF som default) är exakt den gräns en identitetsmodell ska hängas på — bygg inte ett nytt lager.

#### A-2 · Externt system of record för företag/data (PRIV-001, DATA-001) — **DEFERRED**
- **Status:** inte auktoriserat. HD-014 accepterar den lokala, single-sidecar JSON-volymen för den valda driften; den är inte multi-instance och behöver operatörsägda säkerhetskopior.
- **Framtida beställning om beslutet ändras:** välj värd/DB-system of record, definiera fältgräns och migration/retention/restore innan någon customer-data wiring.

#### A-3 · Säker standalone-värddrift (INFRA-001) — **EXTERNAL** — ägare: agent-infra/operatör
- **Beställning:** DNS/TLS/reverse proxy för `grants.salesos.se` enligt runbooken, loopback-bindning,
  edge-rate-limit minst lika strikt som appens, och krypterad off-host-backup av `grants-runtime` med
  återläsningstest. Behåll `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`; ingen receiver/allowlist
  behövs medan live dispatch är avstängd.
- **Acceptans:** publik start använder explicit säker profil; privat/metadata-mål kan inte nås;
  proxy/TLS-konfiguration och backup/restore är verifierade på värden, inte bara beskrivna.

#### A-4 · Kör hosted CI på vald befintlig self-hosted runner (CI-001, BL-014/BL-003) — **IN PROGRESS / EXTERNAL**
- **Humanens val (2026-10-11):** använd befintliga, isolerade/ephemeral labels `self-hosted, linux, x64` i stället för att lösa GitHub-billing.
- `.github/workflows/ci.yml` är uppdaterat till labels. Runner-listning via GitHub API gav 403 i den här integrationen; faktisk tillgänglighet måste verifieras med en workflow-run.
- **Acceptans:** en körning på `main` kör alla steg och blir 6/6 grön; därefter kan en GitHub-admin konfigurera required checks.

#### A-5 · Livepåminnelser/dispatch (PROD-001) — **DEFERRED per HD-014**
- Skarpa utskick och scheduler/worker är inte godkända. Behåll `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0`
  tills en ny Human-beslut namnger receiver, allowlist, ägare och drift-/retry-kontrakt.

---

### FAS B — Agentexekverbart nu (P2: kvalitet och förvaltningsbarhet)

Detta är den kö en `fortsätt`-session ska plocka ur, i ordning.

#### B-1 · Coverage-mätning och kontraktstest av API-ytan (TEST-001) — **KLAR 2026-09-28**
- **Gör:** slå på `node --test --experimental-test-coverage` i ett eget `npm run coverage`-script med ett
  ärligt, lågt initialt tröskelvärde; lista otestade grenar i `docs/status/technical-debt.md`.
- **Acceptans:** `npm run coverage` ger en rapport i CI-loggen; inga nya "täckningstester utan beteende".
- **Utfall:** `npm run coverage` (Node ≥ 22, trösklar 90/80/90, `test/**` exkluderat) ger 95,21 % rader /
  86,33 % grenar / 93,76 % funktioner; kör i CI enbart på Node 22 + UTC eftersom `--test-coverage-*`
  kräver Node 22. Svagast: `persist.js` 89,6/78,6, `profile.js` 86,7/78,7, `validation.js` 85,7/66,7.
- **Varför nu:** 308 gröna tester bevisar inte *vilka* grenar som är oskyddade — särskilt i `persist.ts`
  låsprotokoll och i `webhook-policy.ts` adressklassificering.

#### B-2 · Dela upp `src/api/server.ts` utan att ändra beteende (CODE-001) — **KLAR 2026-09-28**
- **Gör:** bryt ut (1) konfiguration/säkerhetsprofil, (2) middleware (rate limit, auth, request-id, CSP),
  (3) rutthandlers per resurs — transportskalet blir tunt. Inga nya abstraktionslager, ingen ny fil-per-funktion.
- **Acceptans:** identiskt HTTP-beteende (hela sviten grön utan teständringar), varje ny modul < ~300 rader,
  inga cirkulära importer.
- **Utfall:** `server.ts` 1409 → 868 rader. Nya moduler: `src/api/config.ts` (292) konfiguration och
  publik exponering, `src/api/http.ts` (313) loggning, CORS/CSP, body-läsning, parsning, rate limiter,
  `src/api/catalog-source.ts` (75) varmladdning av katalogen. `server.ts` re-exporterar alla tidigare
  publika namn, så `src/index.ts` och testimporterna är oförändrade. Rutthandlarna ligger kvar i
  transportskalet: de delar `grants`-snapshot och `config`, och en uppdelning per resurs skulle kräva en
  ny kontextabstraktion — görs i samband med A-1 när den kontexten ändå behövs.
- **Nya tester:** `test/api-internals.test.mjs` (7) täcker rate limiter-fönster, FIFO-evict och
  katalogens degradering/återhämtning vid trasig JSON — beteenden som förut bara nåddes via HTTP.
- **Varför nu:** varje kommande säkerhetsändring (A-1) landar i samma fil; risken ökar linjärt med storleken.

#### B-3 · Supply chain-härdning i befintligt workflow (CI-002) — **KLAR 2026-09-28**
- **Gör:** SHA-pinna `actions/checkout` och `actions/setup-node`, lägg till `npm audit --audit-level=high`
  som separat gate (finns), plus en enkel secret-scan-gate. **Inget nytt workflow** — bygg i `ci.yml`.
- **Acceptans:** pipelinen är oförändrad i funktion, men referenser är oföränderliga; en nyintroducerad
  hemlighet stoppar bygget.
- **Utfall:** `actions/checkout@11d5960a…` och `actions/setup-node@49933ea5…` (båda `# v4`) SHA-pinnade;
  secret-scan över alla spårade filer i `scripts/lint.mjs` (negativ kontroll: en planterad `AKIA…`-literal
  fällde `npm run lint`); coveragesteget kör på Node 22 + UTC.

#### B-4 · Asynkron persistens-I/O och parallell dispatch (PERF-001) — **M**
- **Gör:** mät först (`/v1/metrics` p95 per rutt under last). Först om mätningen visar det: gör
  `persist.ts` läs/skriv asynkron bakom samma lås, och kör dispatch per hook parallellt med tak.
- **Acceptans:** p95 på `/v1/applications` och `/v1/reminders/dispatch` förbättras mätbart; idempotens och
  låsgarantier oförändrade (samma tester gröna).
- **Not:** hoppa över om mätningen inte visar problem — katalogen är 22 rader och kunderna få.

#### B-5 · A11y-pass på konsolen (UX-001) — **KLAR 2026-09-28**
- **Gör:** fokushantering efter `render()` (i dag ersätts `innerHTML` och fokus tappas utom i sökfältet),
  `aria-live` för toasten, `aria-current` i navigationen, synlig fokusring, tangentbordsgenomgång.
- **Acceptans:** hela flödet katalog → match → utkast → pipeline går att köra med enbart tangentbord;
  toast annonseras; invarianter testade i `test/console-style-policy.test.mjs`-stil.
- **Utfall:** skip-länk till `<main id="main" tabindex="-1">`, `<aside class="nav">` → `<nav aria-label>`,
  `aria-current="page"` på aktiv rad, `aria-pressed` på språkknapparna, `aria-label` på företagsväljaren,
  permanent `role="status" aria-live="polite"`-region för toasten, synlig `:focus-visible`-ring, samt
  fokusåterställning efter `render()`: samma kontroll behåller fokus, vybyte flyttar fokus till `main`.
  Invarianter i `test/console-a11y.test.mjs` (8 tester).

---

### FAS C — Produkt och innehåll (P3, kräver scope eller källor)

| ID | Innehåll | Status/beroende |
|---|---|---|
| C-1 | **OpenAPI-spec** genererad ur rutt-tabellen (DOC-002) | **KLAR 2026-09-28**: `src/api/routes.ts` (deklarativ yta) → `src/api/openapi.ts` (`buildOpenApiSpec()`) → `scripts/openapi.mjs` → `docs/openapi.json`; `test/openapi.test.mjs` jämför tabellen mot dispatchern i båda riktningar och mot den committade filen. **Följdsteg klart (2026-09-28, Arena-session `arena/01a0e8cf`):** specen serveras nu på `GET /v1/openapi.json` av samma `buildOpenApiSpec()` som genererar filen (ingen dubblering), key-skyddad som resten av `/v1`, med ett test som verifierar byte-lika svaret mot `docs/openapi.json`. Kvar som möjlig utbyggnad: generera responsscheman ur `types.ts`. |
| C-2 | **Regional FI-encoding** (ev. T-040) | Kräver färskt källblad (tre parallella 2026-spår) + regionvokabulär i `DATA-MODEL.md` + Human faktagranskning |
| C-3 | **Fler länder/språk** (T-016) | Kräver produktscope: vilka länder, vilka språk, vem faktagranskar |
| C-4 | **AI-autofyll av profil** (T-017) | Kräver dataleverantörs-/juridikscope; får aldrig lagra en inferens som faktum (unknown-semantiken är bindande) |
| C-5 | **Scoring-kalibrering mot utfall** (T-018) | Kräver A-2 och verkliga utfallsdata |
| C-6 | **Branding-konvergens** (UX-002) | **KLAR 2026-09-28** (Arena-session `arena/01a0e8cf`): Human beslutade att designpaketet vinner. `web/styles.css` implementerar nu `branding/`-paketet (Ink/Graphite/Slate-ytor, Mist-text, accent `#FFC857`, sekundär `#7C9CFF`, status healthy/warning/critical, Inter + JetBrains Mono via Google Fonts). Brand-märket (`web/assets/mark.svg`) och favicon används; alla klassnamn bevarade så style-policy-, auth- och a11y-invarianterna håller (335 tester gröna). `?v=` bumpad 5→6. |
| C-7 | **Katalogvård** | Löpande: `node lib/cli.js freshness --days 90` driver listan; varje rad kräver Human faktagranskning per AGENTS.md §3.4 |

---

## 4. Ordning för nästa session

```
1. B-1 coverage-mätning          KLAR 2026-09-28
2. B-3 supply chain i ci.yml     KLAR 2026-09-28
3. B-2 dela upp server.ts        KLAR 2026-09-28
4. B-5 a11y-pass                 KLAR 2026-09-28
5. B-4 endast om B-1/metrics visar ett verkligt problem — kvarstår, ingen mätning visar problem ännu
6. C-1 OpenAPI genererad ur rutt-tabellen  KLAR 2026-09-28
7. C-1 följdsteg: servera specen på /v1/openapi.json  KLAR 2026-09-28
```

A-1/A-2/A-5 förblir deferred enligt HD-014; A-3/A-4 får bara slutföras med värd-/runneråtkomst och
verifierbar operatörskonfiguration. C-spåret kräver fortfarande scope eller källblad. Detta följer
`AGENTS.md`: ingen agent hittar på bidragsfakta, identitetsmodell eller driftstopologi.

## 5. Vad planen medvetet *inte* innehåller

- **Ingen omskrivning till ramverk/DB "för elegansens skull".** Modulen har noll runtime-dependencies,
  och det är en funktion: den kan installeras i en värd utan att dra in ett träd.
- **Inget parallellt auth-system i modulen.** HD-014 accepterar den delade API-nyckeln endast för
  betrodda operatörer i standalone-läget. Multi-user/tenant kräver ett nytt Human-beslut; bygg inte
  en egen identitetsplattform här. Host-kontraktet är avstängt tills dess.
- **Ingen ny CI-pipeline.** `ci.yml` förbättras, den dupliceras inte.
- **Ingen kosmetisk refaktorering** av kod som redan är testad och läsbar.

## 6. Spårbarhet

| Register | Roll |
|---|---|
| `TASKS.md` | Auktoritativt uppgiftsregister (states, ägare, PR-bevis) |
| `BLOCKERS.md` | Öppna blockerare — i dag BL-003 och BL-014, båda externa |
| `HUMAN-DECISIONS.md` | Canonical Human decisions; HD-014 DECIDED standalone (2026-10-10), HD-016/HD-017 DECIDED |
| `docs/STATUS.md` | Session/status log; newest entries at the top |
| `docs/audit/19-RISK-REGISTER.md` | Risk identifiers referenced by this plan |
| `docs/audit/20-IMPLEMENTATION-PLAN.md` | Frozen audit plan 2026-09-21 — superseded as the active plan by this document |
| `docs/status/answers-needed-2026-09-18.md` | Historical answer sheet; current outcome is recorded in HD-014 and BLOCKERS.md |
