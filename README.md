# @salesos/grants — SalesOS Grants module

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-12 (T-047 copy agreement, T-048 CLI help/`--days`/coverage, T-049 dead exports)

**Svenska** | [English below](#english)

Modul till SalesOS som hanterar **bidrag och ansökningar åt företag**: en kvalitetssäkrad
katalog av bidragstyper (nationella, EU, regionala, skatteincitament, rådgivning), en
regelbaserad matchningsmotor mot företagsprofiler och en generator för
ansökningsunderlag — allt på **svenska och engelska**.

Modulen kan användas på fyra sätt:

1. **Agentkonsol** – från en full repository-checkout: `npm start` och öppna `http://localhost:3000` (sju deterministiska agentroller, SV/EN)
2. **Bibliotek** – importeras i SalesOS (`import { matchGrants, orchestrate } from '@salesos/grants'`)
3. **Fristående HTTP-tjänst** – REST API; fungerar även från installerat paket
4. **CLI** – snabba körningar mot exempel- eller kunddata

> **Paketgräns (HD-002):** npm/git-tarballen innehåller medvetet inte `web/`. Library, CLI och
> API följer med, men `GET /` ger därför 404 från ett installerat paket. Agentkonsolen körs tills
> vidare från en full checkout eller via explicit `SALESOS_GRANTS_WEB_DIR`; den ska inte beskrivas
> som en paketerad host-UI.

## Kom igång

Kräver **Node.js ≥ 20.11** (rekommenderat: **22 LTS**, se `.nvmrc` — policyn är
beslutad i HD-003/HD-009; Node 18 är EOL sedan april 2025). CI kör matrisen
Node 20 × 22.

```bash
npm install        # endast devDependency: typescript (kör också prepare → build)
npm run lint       # dependency-free source/CSP/catalog checks
npm run typecheck  # strict TypeScript, utan emit
npm run build      # kompilerar src/ -> lib/
npm test           # bygger + kör hela node --test-sviten en gång (inkl. legacy-smoke)
npm run verify     # lint + typecheck + dependency audit + full test suite
npm run coverage   # täckningsrapport med trösklar 90/80/90 (kräver Node >= 22)
npm run openapi    # genererar om docs/openapi.json ur src/api/routes.ts
bash scripts/ci-local.sh --no-install  # samma Node 20/22 x tre tidszoner som CI
npm start          # startar API:et på port 3000

# Produktionslik lokal container (TLS/reverse proxy körs framför port 3111)
cp .env.production.example .env.production
# ersätt API-nyckeln och verifiera origin/CORS innan start
docker compose -f compose.production.yml up -d --build
curl -fsS http://127.0.0.1:3111/health/ready
```

`compose.production.yml` binder endast till loopback och använder en persistent, named
runtime-volume. `.env.production` är ignorerad av Git och får aldrig checkas in.


Vid git-beroende (`npm i github:GuyverX2/salesos-grants`) bygger `prepare`-steget
`lib/` automatiskt (HD-002-standard).

### VS Code

Öppna repot i VS Code ("File → Open Folder…") — `.vscode/` innehåller:

- **F5** = bygg + starta API:et med debug på `http://127.0.0.1:3100` (servern binder loopback som standard och skriver ut sin adress — webbläsaren öppnar den; `--host 0.0.0.0` exponerar vid behov)
- **Task: build / test** (`Ctrl+Shift+B`, `Terminal → Run Task…`)
- Två CLI-debugprofiler (matcha exempelbolag / generera utkast)
- Rekommenderade tillägg föreslås automatiskt (GitLens m.fl.)

Arbetar du med både detta repo och SalesOS-monorepot: lägg till båda mapparna i
en flermapps-workspace ("File → Add Folder to Workspace…") och spara som
`salesos.code-workspace`.

### Environment och drift

Alla driftvariabler finns i [`.env.example`](.env.example). Kopiera aldrig riktiga
nycklar till repositoryt. Lokalt används loopback och wildcard-CORS som demo-default;
för en publik bindning eller ett publikt origin kräver servern vid uppstart:

```bash
export SALESOS_GRANTS_API_KEY="..."                         # från secret manager
export SALESOS_GRANTS_PUBLIC_ORIGIN="https://grants.example.com"
export SALESOS_GRANTS_CORS_ORIGIN="https://grants.example.com"
export SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private
node lib/cli.js server --host 0.0.0.0 --port 3000
```

Detta fail-closed-beteende är avsiktligt: API-nyckel, exakt same-origin-CORS och
privat-address-blockering får inte glömmas vid exponering. `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED`
är av som standard; slå endast på den efter att webhookmål och driftansvar är verifierade.
`/health/live` används för liveness och `/health/ready` för readiness. Strukturerade
5xx-loggar går till `stderr`; `SALESOS_GRANTS_REQUEST_LOG=1` ger även frivillig request-logg.

### Docker

Bygg och kör med secrets/configuration injicerade vid runtime (inte i image-lager):

```bash
docker build -t salesos-grants .
docker run --rm -p 3000:3000 \
  -e SALESOS_GRANTS_API_KEY="$SALESOS_GRANTS_API_KEY" \
  -e SALESOS_GRANTS_PUBLIC_ORIGIN=https://grants.example.com \
  -e SALESOS_GRANTS_CORS_ORIGIN=https://grants.example.com \
  -e SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private \
  salesos-grants
```

Image-builden kör lint, typecheck och TypeScript-build; containern kör som `node` (icke-root),
serverar endast katalog + webbkonsol och har en liveness healthcheck. Montera
`/app/data/runtime` som persistent volym om pipeline/profiler ska överleva omstart.

### CLI-exempel

```bash
node lib/cli.js list --lang sv
node lib/cli.js show vinnova-innovativa-startups-2026
node lib/cli.js match data/companies/example-sme.json --lang sv
node lib/cli.js draft data/companies/example-sme.json vinnova-innovativa-startups-2026 --lang en --out utkast.md
node lib/cli.js briefing data/companies/example-sme.json --lang sv
node lib/cli.js strategy data/companies/example-sme.json --lang sv --out strategi.md
node lib/cli.js reminders --days 14
node lib/cli.js calendar --days 14 --out deadlines.ics
node lib/cli.js freshness --days 90      # katalogposter att verifiera om
node lib/cli.js host-contract --verify   # värdkontrakt + kapacitetsflaggor (T-051)
```

Profilfilen valideras vid inläsning med samma regler som `POST /v1/match` (`src/profile.ts`): saknat argument, oläsbar fil, trasig JSON eller fel typ på ett nyckeltal ger en rad på `stderr` och exit 1 — aldrig en stacktrace och aldrig en tyst degradering till `needs-review`.

Exempelbolag (alla **syntetiska** — inga riktiga kunddata): `example-sme` (bindande för testsviten), `nordic-spark` (komplett SMF-profil), `vastkust-industri` (större bolag).

### Agentkonsol

I en full checkout serverar `npm start` en tvåspråkig SPA på `/` med sju roller:

| Agent | Vy | Gör |
|---|---|---|
| Översikten | `#/` | KPI, briefing, nästa steg |
| Kartläggaren | `#/catalog` | katalog med sök och typfilter |
| Matcharen | `#/match` | status, poäng, regler, följdfrågor |
| Skrivaren | `#/draft` | markdown-utkast, kopiera/ladda ner |
| Strategen | `#/strategy` | fasplan 1–3 och de minimis-översikt |
| Bevakaren | `#/watch` | deadlines inom 14/30/45/90 dagar |
| Pipen | `#/pipeline` | ansökningsstatus per företag × bidrag |

Rollerna är deterministiska vyer över samma katalog och regelmotor. Det finns en opt-in,
provider-only OpenCode Go-transport för värdapplikationer, men den används inte av
matchning, behörighetsregler eller lagrad bidragsdata.

Konsolen följer designpaketet i [`branding/`](branding/BRAND_GUIDE.md): en kompakt,
premium B2B-skal med mörka ytor (Ink/Graphite/Slate), Mist-text, accent `#FFC857` för
markering och nyckelåtgärder, `#7C9CFF` för sekundärt/länkar samt healthy/warning/critical
som statussemantik. Typografi är Inter + JetBrains Mono (via Google Fonts; inga
font-binärer checkas in) och färger/typ kommer från `branding/tokens/brand-tokens.json`.
Stilen ligger enbart i `web/styles.css` — ingen inline-styling, ingen inline-händelse
(`test/console-style-policy.test.mjs`), och a11y-invarianterna gäller fortsatt
(`test/console-a11y.test.mjs`). Bumpa den delade `?v=`-taggen på både `app.js` och
`styles.css` när någondera ändras.

OpenCode Go används utan ny SDK genom `OpenCodeGoClient` från bibliotekets publika API.
Ange `apiKey`, `model` och vid behov `baseUrl` vid runtime; lägg aldrig nyckeln i repo eller
fixtures. Standardendpointen är `https://opencode.ai/zen/go/v1`. Transporten validerar
provider-svaret, har 15 sekunders per-försök-timeout och begränsad retry för 429/5xx och
nätverksfel; `timeoutMs` kan ställas mellan 1 ms och 120 sekunder.

Byt språk med SV/EN i sidomenyn. Redigera nyckeltal under **Företag** – okända värden ger aldrig tyst godkänt.

Saknas företagsprofil (t.ex. vid körning från ett installerat paket, där `data/companies`
inte ingår) visar konsolen ett formulär för att skapa den första profilen i stället för ett
generiskt fel (T-042).

### API

| Metod | Sökväg | Beskrivning |
|---|---|---|
| GET | `/` | Agentkonsol (SPA) |
| GET | `/v1/metrics` | Latens och volym per rutt (`count`, `avgMs`, `maxMs`, `p50Ms`, `p95Ms`) — i minnet, inga id:n i etiketterna |
| GET | `/v1/openapi.json` | Maskinläsbar OpenAPI 3.1-spec för den körande instansen (samma projektion som `docs/openapi.json`) |
| GET | `/health` | Readiness: status + antal bidrag, företag, agenter + `runtimeState`/`catalogState` (`503` om någon dependency inte går att läsa) |
| GET | `/health/live` | Liveness-probe som bara visar att processen svarar (`200`) |
| GET | `/health/ready` | Explicit alias för readiness-profilen (`/health`) |
| GET | `/v1/stats` | Katalognyckeltal: antal bidrag, öppna fönster, snart stängande |
| GET | `/v1/agents` | De sju agentrollerna (id, namn, uppdrag) på valt språk |
| GET | `/v1/grants?lang=sv&type=eu&q=` | Lista (typ + fritext) |
| GET | `/v1/grants/:id?lang=en` | Ett bidrag i fullständig form + urgency |
| GET/POST | `/v1/match` | `company` eller `companyId` → matchningar + följdfrågor |
| GET/POST | `/v1/draft` | `company`/`companyId` + `grantId` → markdown |
| GET/POST | `/v1/orchestrate?companyId=` | Alla agenter i ett anrop |
| GET | `/v1/reminders?days=14` | Öppna fönster inom N dagar; `closesOn` bär exakt katalogdatum |
| GET | `/v1/freshness?days=90` | Katalogposter att verifiera om: stängda fönster, stängda engångsutlysningar, gamla `checkedOn` |
| GET/PUT | `/v1/companies/:id` | Företagsprofil (seed + runtime) |
| GET/POST/PATCH | `/v1/applications` | Pipeline per företag × bidrag |
| GET | `/v1/briefing?companyId=` | Talbar lägesbild |
| GET | `/v1/strategy?companyId=` | Fasplan 1–3 + de minimis + rapportmarkdown |
| GET | `/v1/aid?companyId=` | De minimis-utrymme (2 Mkr SE / 300 k€ EU) |
| GET | `/v1/calendar.ics?days=14` | iCalendar på respektive posts exakta `closes`-datum |
| GET | `/v1/report?companyId=` | Strategirapport som markdown |
| GET | `/v1/compare?ids=a,b&companyId=` | Sidoställd matchning |
| GET/POST | `/v1/reminders/dispatch` | Webhook-dry-run (POST `{ "dryRun": false }` skickar). Samma deadline skickas **en gång per prenumeration** — loggen ligger i `dispatchLog`; `{ "force": true }` skickar om |
| GET/POST | `/v1/webhooks` | Prenumerera på deadline-trösklar |

**Maskinläsbar spec:** `docs/openapi.json` (OpenAPI 3.1) genereras ur rutt-tabellen i
`src/api/routes.ts` med `npm run openapi` — den skrivs aldrig för hand. Både filen och den
körande tjänstens `GET /v1/openapi.json` byggs av samma `buildOpenApiSpec()` (`src/api/openapi.ts`),
så endpointen och den committade filen kan aldrig glida isär — och specen finns tillgänglig även
från ett installerat paket, där `docs/` inte följer med. `npm run openapi:check`
och `test/openapi.test.mjs` fäller bygget om specen, tabellen och dispatchern i
`src/api/server.ts` inte beskriver samma yta. Tabellen ovan är läsguiden; specen är kontraktet.

Datumkänsliga endpoints accepterar en ISO-8601-datumtid med explicit tidszon (`Z` eller `±HH:MM`)
i `now` för reproducerbara körningar; tidszonlösa och ogiltiga kalenderdatum ger `400` i stället för
att tolkas olika beroende på serverns lokala tidszon. Samma instant används genom hela
`orchestrate`-svaret, inklusive datumraden i `/v1/strategy` och `/v1/report`; utan parametern
används aktuell tid som tidigare.

### API-säkerhet (T-010 / HD-007: intern sidecar)

- Felkoder: felaktig JSON → `400`, icke-objekt-body eller ofullständig `company`-profil (`id`/`name`/`country`) → `400`, ogiltig `now`/`days` → `400`, saknad/fel `x-api-key` → `401`, okänt bidrag/företag → `404`, för stor body → `413`, överskriden requestbudget → `429` med `Retry-After`.
- Body-gräns: 1 MiB som standard, via `SALESOS_GRANTS_MAX_BODY_BYTES` (byte; ogiltiga eller större än 50 MiB faller tillbaka till standard).
- Rate limiting: `/v1/*` har en in-processgräns på 600 requests per källadress och rullande minut (`SALESOS_GRANTS_RATE_LIMIT_PER_MINUTE`), med `429`/`Retry-After`. Det ersätter inte en reverse-proxy/WAF-gräns och gäller inte health/static.
- Profilvalidering (T-040): `company`-profiler och `PUT/POST /v1/companies` valideras till formen — fel typ på nyckeltal (t.ex. `"8"` i stället för `8`) ger `400` i stället för att lagras och tyst försämra varje regel till `unknown`. `country` krävs när en `PUT/POST /v1/companies/{id}` skapar en profil; deluppdateringar av en befintlig profil behåller utelämnade fält. Okända fält släpps igenom.
- Loggning (T-040/T-041): serversidan loggar **endast** 5xx som JSON-rader på `stderr` (`level`, `ts`, `method`, `path`, `status`, `message`); 4xx är förväntad klientfel och hålls tysta. `path` är en route-template (t.ex. `/v1/companies/*`), aldrig ett rått ID. Sätt `SALESOS_GRANTS_REQUEST_LOG=1` för en rad per request; även dessa rader använder samma säkra route-label.
- Korrelations-id (T-041): varje svar bär `x-request-id`. Skickar klienten med ett eget (enkelt token, 1–64 tecken) återanvänds det; annars genereras ett. Samma id står i loggrader → ett kundärende kan matchas mot en loggrad.
- Utgående webhooks (T-041): sätt `SALESOS_GRANTS_WEBHOOK_HOSTS=hook1.example.com,hook2.example.com` för att begränsa vilka värdar en prenumeration får peka på (rekommenderas så fort sidotjänsten når interna nät). Tom variabel = dagens beteende (endast scheme-kontroll).
- Mätvärden (T-046): mätpunkten registreras innan någon tidig retur, så preflight (`OPTIONS`), avvisade requestmål och `429` räknas också. `GET /v1/metrics` ger latens/volym per rutt ur minnet (p95 över de senaste 200 proverna per rutt, högst 100 ruttetiketter). Kända rutter använder deklarerade templates (`/v1/<resurs>/*`); okända paths och tillgångar hamnar i säkra buckets utan råa segment. Varken ID:n eller query-värden läcker in i etiketter. Samma `x-api-key`-regel som övriga `/v1/*`. Ingen persistens — värdena nollas vid omstart.
- Katalogomladdning (T-045): `data/grants/*.json` läses om när filerna ändras (mtime+storlek, kontrollintervall `SALESOS_GRANTS_CATALOG_REFRESH_MS`, standard 2000 ms, `0` = lås katalogen till starttillfället). En redigering som **inte** klarar valideringen behåller förra fungerande katalog och syns som `catalogState: error` i `/health` — tjänsten går aldrig ner av en redigering.
- Utgående webhook-IP-policy (T-032b/T-056/T-057): sätt `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private` för att neka prenumerationer vars värd löser ut i loopback, RFC1918, länk-lokal (inkl. molnmetadata `169.254.169.254`), CGNAT, ULA, multicast eller reserverade/documentation-nät. IPv6-kontrollen inkluderar bland annat `2001::/23`, `3fff::/20`, `5f00::/16`, lokal NAT64 och deprecated IPv4-compatible-format, utöver mappade/NAT64-embeddade privata IPv4-adresser. Detta kontrolleras både när prenumerationen skapas (`400` med orsak) och före varje utskick (den blockerade värdadressen kontaktas aldrig). Vid ett godkänt, icke-allowlistat utskick pinnas anslutningen till den kontrollerade DNS-adressen och 30x-redirects följs inte, så en DNS-rebinding eller redirect kan inte byta till en ny okontrollerad destination. `off` är fortsatt lokal-demo-standard och gör ingen DNS-fråga, men **vägras vid publik bindning/publikt origin**: då är `block-private` ett startkrav. En värd som uttryckligen står i `SALESOS_GRANTS_WEBHOOK_HOSTS` är undantagen från IP-klassificeringen — den har operatören pekat ut med avsikt — men får fortfarande inga automatiska redirects. Ett okänt värde lämnar policyn av och rapporteras i `/health`.
- Utskicksidempotens (T-044): varje (`prenumeration`, `bidrag`, `stängningsdatum`) skickas en gång och sparas i runtime-state (`dispatchLog`, senaste 2000 posterna). Misslyckade utskick **registreras inte**, så nästa körning försöker igen.
- Utskicksretry: högst tre försök per prenumeration med kort backoff (0/50/150 ms) och 5 s per-försök-timeout. Både retry-bara HTTP-statusar (429/500/502/503/504) **och transportfel** (t.ex. `ECONNRESET`, timeout) försöker om inom samma budget; sista felet rapporteras i resultatet. 4xx utom 429 försöker aldrig om. DNS-upplöst IP-filtrering ligger kvar bakom HD-014.
- Publik värd (T-052/T-056): sätt `SALESOS_GRANTS_PUBLIC_HOST=grants.salesos.se` (eller `SALESOS_GRANTS_PUBLIC_ORIGIN=https://grants.salesos.se`) så beskriver svarspolicyn den publika adressen även när processen själv ser HTTP bakom en proxy. Varje svar får då en CSP (`script-src 'self'`, `style-src 'self' https://fonts.googleapis.com` — **ingen** `unsafe-inline` sedan T-054, `connect-src 'self' <origin>`, `frame-ancestors 'none'`), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` och — när ursprunget är https — HSTS (`SALESOS_GRANTS_HSTS=off` stänger av, `SALESOS_GRANTS_FRAME_ANCESTORS` ändrar inbäddning). `/health` rapporterar `publicOrigin`. **Säker startprofil:** en publik origin eller icke-loopback-bind vägras om `SALESOS_GRANTS_API_KEY` saknas eller är kortare än 32 UTF-8-byte, om CORS är `*`/inte exakt samma origin, eller om webhook-IP-policyn inte är `block-private`. Ogiltig explicit `PUBLIC_HOST`, `PUBLIC_ORIGIN` eller `CORS_ORIGIN` avvisas också vid start i stället för att tyst falla tillbaka till en permissiv standard. Driftsättning för `grants.salesos.se`: [`docs/deployment/public-host-grants-salesos-se.v1.md`](docs/deployment/public-host-grants-salesos-se.v1.md).
- CORS: `Access-Control-Allow-Origin: *` är endast lokal-demo-standard. Vid publik start måste `SALESOS_GRANTS_CORS_ORIGIN` exakt vara `https://din-domän`; en wildcard startar inte processen.
- Felhantering i konsolen: varje asynkron DOM-hanterare går genom `guard()` i `web/app.js`, så ett misslyckat anrop (validerings-`400`, `500`, nätverksfel) visas som serverns meddelande i toasten i stället för att tystna som en ohanterad promise.
- Konsolen med API-nyckel (T-053): när `SALESOS_GRANTS_API_KEY` är satt visar konsolen en **upplåsningsvy** i stället för att varje anrop ska 401:a. Nyckeln sparas i flikens `sessionStorage` som standard och på enheten (`localStorage`) bara om du kryssar i "Kom ihåg på den här enheten"; fungerar även när webbläsarlagring är blockerad (minnesfallback). Den skickas alltid som `x-api-key`-huvud, aldrig i en URL, och rapport-/kalenderhämtningarna går nu via `fetch` så att huvudet följer med. En nyckel är en **delad driftshemlighet, inte per-användaridentitet** — det är HD-007:s modell; riktig autentisering är ett eget beslut.
- API-nyckel: sätt `SALESOS_GRANTS_API_KEY=<hemlighet>` — då kräver alla `/v1/*` headern `x-api-key`. `/` och `/health` är alltid öppna. Vid publik exponering krävs minst 32 UTF-8-byte; skapa en slumpmässig nyckel i en secret manager (längd ensam garanterar inte slumpmässighet).
- Värdkontrakt (T-051): `GET /v1/contract` returnerar den typade beskrivningen, digest och de effektiva kapacitetsflaggorna; `/health` rapporterar `hostMode`, `capabilities`, `capabilityEnvVars` samt `invalidCapabilityValues` (en felstavad flagga syns i stället för att tigas bort). Fel som bär en typad kod får `code` (och i förekommande fall `capability`/`envVar`) i svarskroppen; äldre fel behåller sin `{ "error": ... }`-form.
- Bindning: loopback som standard (`127.0.0.1:3000`, port via `PORT`) — rekommenderat även i produktion, med proxyn på samma värd. Exponera med `node lib/cli.js server --port 3000 --host 0.0.0.0` **endast** om proxyn kör på en annan maskin, och brandvägga då porten; `SALESOS_GRANTS_HOST` eller (rekommenderat) en reverse proxy.

### Host adapter (T-051; dormant under HD-014)

`salesos-grants` kan bäddas in i en värdprodukt (SalesOS, PropertyX, LegalOS) på två sätt, med
**samma svar** (djuptestat i `test/host-adapter.test.mjs`): in-process via den stateless porten
`createHostAdapter()`, eller via sidotjänstens `POST /v1/match` med `company` i bodyn. Porten
läser aldrig `data/runtime/state.json`, skriver inget och härleder aldrig ett saknat faktum.

Allt värdriktat är reserverat bakom flaggor som är **av** som standard (`src/capabilities.ts` är
den enda flaggmekanismen; endast `1`/`true`/`yes` slår på en flagga, allt annat lämnar den av):

| Flagga | Standard | Effekt när den är på |
|---|---|---|
| `SALESOS_GRANTS_HOST_ADAPTER_ENABLED` | av | porten kan skapas; host-läget aktiveras |
| `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED` | av | lokala demoskrivningar (`/v1/companies*`, `/v1/applications*`, `/v1/webhooks*`) tillåts i host-läge |
| `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED` | av | `POST /v1/reminders/dispatch { "dryRun": false }` skickar på riktigt i **alla** lägen |

I host-läge svarar den lokala skrivytan `403` med `code: CAPABILITY_DISABLED` och namnet på den
variabel som saknas — det är regeln som hindrar sidotjänsten från att bli en tyst andra-CRM.
Förhandsvisningar och läsningar påverkas inte. I både host- och standalone-läge kräver ett riktigt
webhookutskick uttryckligen `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=1` (T-056); local runtime-writes
är däremot fortsatt tillåtna i standalone-läge.

```bash
node lib/cli.js host-contract            # kontrakt, digest och effektiva flaggor
node lib/cli.js host-contract --verify   # efterinstallationskontroll (exit != 0 vid fel)
node lib/cli.js host-contract --json     # maskinläsbart, för värdenens CI
curl -s localhost:3000/v1/contract       # samma beskrivning över HTTP
```

Kontraktet är versionerat (`salesos-grants.host-adapter` v1.0.0) med ett deterministiskt
SHA-256-digest och regeln *samma major, värdfamiljens minor ≤ tjänstens minor*. Fullständig
specifikation, datagräns och ändringsregler: [`docs/design/salesos-host-adapter.v1.md`](docs/design/salesos-host-adapter.v1.md).
**Humanens beslut 2026-10-10 (HD-014):** tjänsten ska tills vidare vara en begränsad, fristående
sidotjänst. Ingen CRM-/databasskrivning, per-användarautentisering, tenant-isolering eller live-
dispatch är godkänd. Host-adaptern är kvar som en avstängd framtida kopplingspunkt; ändra inte
flaggorna för att kringgå beslutet. Se [`docs/HD-014-status-v1.md`](docs/HD-014-status-v1.md).

### Lokal runtime-state (T-031)

Profiler, pipeline och webhooks som ändras via API lagras fortsatt i
`data/runtime/state.json` (eller `SALESOS_GRANTS_RUNTIME_DIR`). Format v1 valideras
före läsning/skrivning; äldre versionslösa envelope läses och uppgraderas
vid nästa mutation. Skrivningar låses, fsyncas och ersätter filen atomiskt via unik
tempfil. Runtime-katalogen hålls privat (`0700`) och state/backup-filerna skrivs
med `0600`; ett befintligt persistent volume stramas åt vid varje skrivning.
`state.json.bak` innehåller en validerad återställningspunkt.

Korrupt, ofullständig eller okänd-version state ger ett uttryckligt 500-fel — den
behandlas aldrig som en legitim tom pipeline. När felet anger att backup finns kan
en lokal operatör återställa explicit med biblioteksexporten `recoverRuntime()`.
En giltig primärfil skrivs inte över av recovery. Enligt HD-014 är detta den godkända
persistensen för den **begränsade fristående sidotjänsten**, inte ett SalesOS/CRM-system
of record eller en multi-instance-lösning. Filen kan innehålla känsliga företags- och
ansökningsuppgifter: begränsa volymåtkomst och ordna/testa operatörsägda off-host-backuper
innan verkliga uppgifter lagras.

Svar är alltid tvåspråkiga där det är innehåll (`{ "sv": ..., "en": ... }`) och
enkelpråkiga där `lang` valts.

## Hur matchningen fungerar

- Varje bidrag har **behörighetsregler** (`hard`/`soft`) utvärderade mot företagsprofilen.
- En **implicit geografiregel** (hård) gäller alltid: bidragets `geography` måste täcka
  företagets land — exempelvis blir ett danskt bolag `ineligible` för rena SE-bidrag.
  Saknas landet i profilen blir utfallet `unknown`, aldrig ett falskt avslag. Namngivna
  mängder (`EU`, `EEA`, `EUROSTARS`, `HE_ASSOCIATED`, `INTERREG_OKS`, `ANY`) underhålls
  på ett enda ställe: `src/engine/geo.ts`.
- Regionala villkor kan uttryckas som hård `eq` mot `CompanyProfile.region` (t.ex.
  `Västra Götaland`). Saknas region blir utfallet `unknown`; fel region blir `ineligible`.
  Äldre VGR-texter nämnde en Göteborgsområdesexklusion, men den syns inte på 2026-sidan;
  motorn exkluderar därför inte Göteborg utan visar en `watchFor`-notis.
- Reglerna är strikta: `eq` jämför utan typblandning (booleskt mot booleskt, tal mot tal,
  sträng mot sträng), `countIn`/`includesAny` räknar distinkta partnerländer och kan
  exkludera sökandens eget land (`excludeApplicantCountry`).
- Valutor använder en gemensam enum: `SEK|EUR|DKK|NOK`. Äldre profilbelopp och regler utan
  `currency` är SEK. Icke-SEK-värden ligger i `localFinancials`; monetära regler jämför
  bara samma valuta. Saknad/motsatt valuta blir `unknown` — ingen implicit FX-konvertering.
- Okända värden (t.ex. omsättning) ger status **needs-review** — aldrig tyst godkänt.
  `unknownSoftRules` berättar hur många mjuka krav som är oprövade.
- Hard-regel ej uppfylld → **ineligible**. Soft-regel ej uppfylld → **conditional**.
- Poäng 0–100 baseras på taggöverlapp + regelresultat.
- **Sortering (T-038):** status → **fönsterstatus** (`öppet/löpande` → `öppnar senare` → `stängt`) → fas → poäng. Ett stängt fönster kan inte sökas, så det rangordnas alltid under bidrag som går att skicka i dag.
- Rekommendationstexten följer fönstret: öppet → ”Sök – kraven är uppfyllda.”, öppnar senare → ”Förbered ansökan – kraven är uppfyllda.”, **stängt → ”Behörig, men ansökningsfönstret är stängt – kan inte sökas just nu.”** Nästa steg föreslår aldrig utkast eller pipeline för en stängd utlysning.
- `recommendation` renderas **per språk** — `sv` och `en` är varsin riktig text.
- Resultatet innehåller **följdfrågor** att ställa till företaget — perfekt för
  SalesOS-uppgifter och kunddialog.

## Lägg till ett nytt bidrag

Redigera `data/grants/<år>.json` (eller peka ut egen katalog med `SALESOS_GRANTS_DATA_DIR`).
Sedan HD-012/T-024 gäller filayouten: `2026.json` håller svenska nationella/regionala
poster **och** delade EU-program; nationella DK/NO/FI-poster läggs i `dk-2026.json`,
`no-2026.json` och `fi-2026.json` (delade EU-program dupliceras aldrig till landfiler).
Alla filer läses och valideras tillsammans och `id` måste vara unikt även mellan filer.
**Validering sker vid inläsning** (`validateGrant`, kastar vid fel). Obligatoriska fält:
`id` (unikt, även mellan filer), `provider`, `name.sv/en`, `summary.sv/en`,
`type` (`national|eu|regional|tax|advisory`), `geography[]` (ISO-koder eller namngivna
mängder), `eligibility[]`, `bestFor.sv/en`, `watchFor.sv/en`, `fitTags[]`,
`phase` (1–3), `url`, `sources[]` (minst en källa) och `checkedOn` (ISO-datum).
`applicationWindow.timeZone` kan ange en validerad IANA-zon per utlysning;
utelämnat behåller `Europe/Stockholm` för alla befintliga poster.
Regler valideras per post: unikt `id` inom bidraget, icke-tomt `field`,
`op` ∈ `lte|gte|lt|gt|eq|between|exists|countIn|includesAny`, `severity` ∈ `hard|soft`,
`label.sv/en`, samt op-specifika krav (`between` kräver `min`+`max`; `eq` kräver
`value` (number|boolean|string); `lt/lte/gt/gte` kräver numeriskt `value` eller `min`/`max`;
`countIn` kräver `values[]` + heltals-`min >= 1`; `includesAny` kräver `values[]`). Sätt
`currency` på monetära DKK/NOK/EUR-regler; utelämnat betyder legacy-SEK.
Validatorn avvisar även null/array i objektblock, icke-ändliga eller omvända belopps-/
varaktighetsintervall, omöjliga/omvända kalenderdatum, okända geo-set, icke-boolesk
`recurring` samt relativa, icke-HTTP(S) eller credential-bärande `url`/`sources`.
Se `docs/DATA-MODEL.md` för hela kontraktet.

### Katalogvård (T-039)

Katalogen är modulens kärnvärde: varje rad lovar att fönster, belopp och regler
kontrollerats mot primärkällor på `checkedOn`. Det löftet åldras, och en stängd
engångsutlysning är värre än ett gammalt datum — den är en död lead.

```bash
node lib/cli.js freshness            # standard: 90 dagar
node lib/cli.js freshness --days 30  # striktare
curl "http://127.0.0.1:3000/v1/freshness?days=90"
```

Rapporten listar bara rader som behöver åtgärd, värst först:

| Flagga | Betyder | Åtgärd |
|---|---|---|
| `DEAD` | fönstret har stängt **och** `recurring` är `false` | kan inte öppnas igen utan ny källdata — uppdatera eller ta bort raden |
| `CLOSED` | fönstret har stängt, programmet är återkommande | bevaka nästa omgång; uppdatera `checkedOn` när ny utlysning publiceras |
| `STALE` | `checkedOn` är äldre än tröskeln | verifiera om mot primärkällan och uppdatera `checkedOn` |

Konsolens **Bevakaren**-vy visar samma sammanfattning. Rapporten ändrar aldrig
data: nya grant-fakta kräver primärkälla och Human-granskning (se `AGENTS.md` §3.4).

## Arkitektur & datamodell

Börja i [docs/README.md](docs/README.md) för canonical kontra historisk dokumentation.
Se därefter [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) och [docs/DATA-MODEL.md](docs/DATA-MODEL.md).
Färdiga audits och intelligence-pack ligger under [docs/archive/completed/](docs/archive/completed/).
Bakgrundsmaterialet från första kundfallet ligger under [docs/background/](docs/background/)
(hanvisat internt; inget av det — eller riktiga kundprofiler — publiceras med npm-paketet,
se `files` i `package.json`).

## Ansvarsbegränsning

Belopp, villkor och datum hämtade från källor som kontrollerats 2026-09-04–2026-09-07 och kan ändras.
Modulen är ett beslutsstöd — verifiera alltid aktuell utlysningstext hos bidragsgivaren.

---

# English

A SalesOS module for **managing grants and applications for companies**: a curated
catalog of funding types (national, EU, regional, tax incentives, advisory), a
rule-based eligibility engine matched against company profiles, and a generator for
application drafts — all in **Swedish and English**.

Four usage modes: **agent console** (`npm start`, open `/`), **library**
(import into SalesOS), **standalone HTTP service**, or **CLI**.

## Quick start

```bash
npm install && npm run build && npm test && npm start
```

```ts
import { loadGrants, matchGrants, generateDraft } from '@salesos/grants';

const grants = loadGrants();
const result = matchGrants(companyProfile, grants, 'en');
const draft = generateDraft(companyProfile, result.matches[0].grant, 'en');
```

See the API table and matching rules above (identical for both languages).
Data lives in `data/grants/*.json` and `data/companies/*.json`; override the data
directory with `SALESOS_GRANTS_DATA_DIR`.

**Status:** v0.3.0 — **22** funding entries as of September 2026 (16 Swedish/EU in `2026.json`
plus 6 Nordic rows in `dk-` / `no-` / `fi-2026.json`), each with sources and a `checkedOn` date.
Background material stays internal and outside the package; test/company seed data is synthetic
(see `data/companies/example-sme.json`). Matching ranks open and upcoming windows above closed
ones and never recommends applying to a closed call; `node lib/cli.js freshness` (or
`GET /v1/freshness`) lists catalog rows whose window has closed or whose sources are stale.
Nordic DK/NO/FI rows are implemented for the two Human-approved batches (HD-012, HD-015); any
further Nordic row — including regional Finland — needs a new sourced sheet and a new Human
decision.
