# Arkitektur — @salesos/grants

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-17 (T-051 host adapter contract + capability flags)

## Mål

- **Två driftlägen**: fristående tjänst ELLER inbäddad modul i SalesOS — samma kärna.
- **Innehåll som data**: bidrag, regler och texter ligger i JSON, inte i kod. Nya
  bidrag läggs till utan kodändring.
- **Tvåspråkighet som förstaklassborgare**: allt kundinnehåll är `{ sv, en }`;
  API/CLI väljer språk via parameter.
- **Noll runtime-beroenden**: endast Node.js standardbibliotek → enkel
  integration och liten attackyta. TypeScript är endast devDependency.

## Lager

```
data/                       innehåll (bidragskatalog, företagsprofiler, mallar)
  ├── grants/*.json         katalogposter (idag `2026.json`; D11 planerar `<land>-<år>.json`)
  ├── companies/*.json      exempel-/kundprofiler (seed)
  └── runtime/              skrivbar persistens (gitignore: ansökningar, profil-edits)

web/                        agentkonsol (SPA, noll bygge, serveras av API:t)
  ├── index.html
  ├── styles.css
  ├── app.js
  └── assets/               logotyp, hero, briefing-ljud

src/
  types.ts                  domäntyper (Grant, CompanyProfile, MatchResult, ApplicationRecord, ...)
  i18n.ts                   delade UI-strängar (sv/en) + pick()
  catalog.ts                strikt inläsningsvalidator: nested shapes, ranges,
                            semantiska datum, geo-set och HTTP(S)-källor
  persist.ts                validerad/versionerad lokal state; låst read-modify-write,
                            fsync + atomisk rename + explicit backup-recovery;
                            identitetsverifierad låsstöld + ägarkontrollerad frigivning (T-037)
  agents.ts                 orkestrering av sju specialistagenter
  timezones.ts              process-TZ-oberoende IANA-konvertering; Stockholm-default
  engine/
    deadlines.ts            ansökningsfönster → urgency (öppen/stänger om X dagar);
                            fönstrets IANA-zon eller Europe/Stockholm-default
    geo.ts                  namngivna landsmängder (EU, EEA, EUROSTARS,
                            HE_ASSOCIATED, INTERREG_OKS, ANY) — enda källan
    match.ts                regelutvärdering (hard/soft/unknown) → status + poäng;
                            implicit geografiregel + region-eq + countIn/includesAny +
                            strikt eq för boolean/number/string (ingen 0/1-tvingning);
                            valuta-strikta monetära regler, ingen implicit FX;
                            valfria ScoreWeights (samma beteende när de utelämnas)
    completeness.ts         profilkompletthet 0–100 + saknade fält
    reminders.ts            deadlines inom N dagar + exakt closesOn-katalogdatum
    freshness.ts            katalogvård: stängda fönster, döda engångsutlysningar,
                            stale checkedOn — deterministisk i `now` (T-039)
    ics.ts                  kalenderexport från closesOn (aldrig avrundad countdown)
    briefing.ts             talbar/skrivbar lägesbild
  application/
    draft.ts                genererar ansökningsutkast (markdown) per språk
  capabilities.ts           kapacitetsflaggor (T-051): SALESOS_GRANTS_*_ENABLED,
                            default OFF, strikt tolkning, fail-closed
  host/
    contract.ts             värdkontraktet v1: typad beskrivning, deterministiskt
                            digest, kompatibilitetsregel, datagräns (T-051)
    adapter.ts              stateless SalesOSGrantEnginePort (match/draft/reminders/
                            completeness/aid/strategy) — läser aldrig runtime-state
  api/server.ts             HTTP-API: rutt-tabell och handlers (node:http, probes,
                            request/body timeouts, dispatch-serialisering).
                            Re-exporterar modulerna nedan för bakåtkompatibilitet.
  api/config.ts             serveroptioner, publik host/origin, HSTS, gate mot
                            osäker publik exponering
  api/http.ts               transportlager: strukturerad loggning, request-id,
                            CORS/CSP-headers, body-läsning, parsning, rate limiter
  api/catalog-source.ts     varmladdning av katalogen: behåller senast giltiga
                            katalog och rapporterar degraderat tillstånd
  api/routes.ts             deklarativ beskrivning av HTTP-ytan (metod, sökväg,
                            auth, parametrar, statuskoder) — källa för
                            docs/openapi.json, verifierad mot dispatchern
  api/validation.ts         transportvalidering för webhook- och pipeline-mutationer
  api/static.ts             path-safe, streamad servering av web/
  cli.ts                    kommandoradsgränssnitt
  index.ts                  publik exportsurface för inbäddning i SalesOS
```

## Värden/integrationsgräns (T-051)

```text
SalesOS / PropertyX / LegalOS      (host-produkt, system of record)
        │  createHostAdapter()  "option A"  ── eller ──  POST /v1/match  "option B"
        ▼
src/host/adapter.ts                stateless port: CompanyProfile in, härledda svar ut
        ▼
src/host/contract.ts               v1.0.0 + SHA-256-digest + kompatibilitetsregel
        ▼
engine/ + application/ + data/grants/*.json
```

- Porten läser **aldrig** `data/runtime/state.json`, skriver inget och härleder aldrig
  ett saknat faktum: okänt förblir okänt. Host-ägda `ApplicationRecord[]` och
  `ScoreWeights` skickas in i anropet i stället för att läras lokalt.
- In-process-svaret och sidecar-svaret är **identiska** för samma indata (djuptestat),
  så en host kan byta driftläge utan beteendeändring.
- Allt är reserverat bakom `SALESOS_GRANTS_*_ENABLED` (default OFF). I host-läge
  svarar den lokala demo-skrivytan (`/v1/companies*`, `/v1/applications*`,
  `/v1/webhooks*`) **403 `CAPABILITY_DISABLED`** om inte
  `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=1` satts — det är regeln som hindrar
  sidotjänsten från att bli en tyst andra-CRM. `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=1`
  krävs dessutom för varje riktigt webhookutskick — även standalone — medan previews/läsningar
  förblir tillgängliga. Se `docs/design/salesos-host-adapter.v1.md` och `docs/integration/T-056.md`.
- Kontraktet är runtime-agnostiskt: ingen OpenClaw- eller provider-import får finnas
  i `src/host/**` eller `src/api/**`. OpenClaw är en runtime, inte arkitekturen.
- Konsolen stylas uteslutande via `web/styles.css` (T-054): inga `style`-attribut, inget inline
  stilblock och inga inline-händelsehanterare i `web/`, så svarspolicyn kan köra
  `style-src 'self' https://fonts.googleapis.com` utan `'unsafe-inline'`. Dynamiska bredder blir
  bucket-klasser. Ändringar i `web/` ska bumpa den delade `?v=`-versionen för både `app.js` och
  `styles.css`.
- Konsolen är same-origin mot API:t och bär driftsättningens åtkomstnyckel som huvud
  (`x-api-key`, T-053): aldrig i en URL, sparas i fliken som standard och på enheten bara efter
  samtycke. Nyckeln är en delad driftshemlighet, inte per-användaridentitet — riktig autentisering
  är ett öppet HD-014-spår och får inte uppfinnas i konsolen.
- Den publika ytan är en egen förtroendegräns (T-052): processen antar att `Host`,
  `X-Forwarded-*` och request-target kommer från internet. Svarspolicyn (CSP m.m.) sätts en gång
  per svar i `src/api/server.ts` och beskriver den publika adressen via
  `SALESOS_GRANTS_PUBLIC_HOST`/`_PUBLIC_ORIGIN`; proxyn i `docs/deployment/…` äger TLS, DNS och
  brandvägg. Ingen route får sätta egna säkerhetshuvuden.
- Utgående webhooks är en egen förtroendegräns (T-032b): `engine/webhook-policy.ts`
  klassar den uppslagna adressen (loopback, RFC1918, länk-lokal/molmetadata, CGNAT,
  ULA, multicast, reserverat och särskilda IPv6-prefix enligt IANA-registret) och `SALESOS_GRANTS_WEBHOOK_HOSTS` är den uttryckliga
  undantagslistan. Policyn är av som standard; samma kontroll körs vid prenumeration
  och före varje utskick, och en nekad värd kontaktas aldrig.

## Agentkonsolen

Sju deterministiska agentroller, samma kärna som biblioteket (ingen LLM/provider-runtime):

| Agent | UI | Uppgift |
|---|---|---|
| Översikten / Command | `#/` | KPI, nästa steg, briefing |
| Kartläggaren / Mapper | `#/catalog` | katalog, filter, källor |
| Matcharen / Matcher | `#/match` | hard/soft/unknown mot profil |
| Skrivaren / Writer | `#/draft` | masterutkast per språk |
| Strategen / Strategist | `#/strategy` | fasplan 1–3 och de minimis-översikt |
| Bevakaren / Watcher | `#/watch` | daysToClose, påminnelser |
| Pipen / Pipeline | `#/pipeline` | ansökningsstatus per företag × bidrag |

SPA:n finns i `web/` och serveras från en full repository-checkout. Den är medvetet
package-exkluderad enligt HD-002; installerat npm/git-tarball innehåller library/CLI/API men
inte konsolassets, om inte `SALESOS_GRANTS_WEB_DIR` pekar på en separat levererad webbkatalog.

`orchestrate(company, grants, lang, now?)` kör match + completeness + reminders + briefing +
next-actions + strategi i ett anrop (`GET /v1/orchestrate`). Ett injicerat `now` bärs genom
hela resultatet, inklusive strategirapportens datum; uteblivet argument behåller realtidsbeteendet.

## Matchningsflöde

```
CompanyProfile ──┐
                 ├─► matchGrants() ─► per bidrag:
Grant[] ─────────┘     0. implicit geografiregel (hård): grant.geography måste
                          täcka company.country; land saknas → unknown (inte fail)
                       1. utvärdera EligibilityRule[] mot profilfält (dot-path)
                          - värde saknas eller har fel primitiv typ → 'unknown'
                            (aldrig 0/1-tvingning mot booleska regler; ingen
                            strängnormalisering/case-folding för region)
                          - eq på string används för regionvillkor (T-019), t.ex.
                            VGR: company.region måste vara exakt "Västra Götaland"
                          - countIn/includesAny: mängder expanderas via geo.ts;
                            excludeApplicantCountry = partner måste sitta i annat land
                          - hard + fail   → ineligible
                          - hard + unknown→ needs-review
                          - soft + fail   → conditional
                       2. poäng = 60 + taggöverlapp (max +20) ± regelresultat
                       3. urgency från applicationWindow (öppen/stängd/återkommande)
                    ─► sorterat MatchResult + följdfrågor (unknown-regler)

Sortering (T-038): statusrank → **fönsterstatus** → fas → poäng, där
fönsterstatus är `öppet/löpande` (0) → `öppnar senare` (1) → `stängt` (2).
`isWindowClosed()` i `engine/deadlines.ts` skiljer ”stängt” från ”öppnar
senare”, som båda ger `windowOpen: false`. Syftet: en utlysning som inte kan
sökas i dag ska aldrig presenteras före en som kan det, och next-actions
filtrerar bort stängda fönster från utkast- och pipeline-förslagen.
```

### Designbeslut: okänt ≠ godkänt (och R-4:s räknare)

Om ett krav inte kan utvärderas (värde saknas i profilen) statusas matchningen som
`needs-review` (hård regel) eller lämnas orörd (mjuk regel) och kravet lyfts som
**följdfråga**. `GrantMatch.unknownSoftRules` (T-006/R-4) räknar de *mjuka* okända
kraven så att en yta kan visa "behörig med reservation" utan att tolka
`ruleOutcomes`. **Status ändras medvetet inte** av den: att låta mjuka okända
räknas in i status skulle tyst ändra kundbesked i varje profil med luckor, och
skulle kollidera med de TI-oberoende fix-punkterna i testsviten — osäkerheten är
redan synlig via följdfrågorna.

### Tvåspråkiga rekommendationer (R-5)

`recommendation.sv` och `.en` byggs var för sig i respektive språk (regel-etiketter
och rek-strängar väljs per språk) — aldrig samma sträng i båda fälten.

## Integrationspunkter mot SalesOS

1. **In-process**: `import { matchGrants, generateDraft }` – lägst latens.
2. **HTTP**: kör API:t som intern sidotjänst; SalesOS anropar `/v1/match` och `/v1/draft`.
   Bindningen är loopback som default. CORS är `*` som default men konfigurerbar; extern
   exponering kräver reverse proxy, API-nyckel och ett beslutat authz/tenant-kontrakt.
3. **Data-synk**: företagsprofiler kan serialiseras från SalesOS CRM-fält
   (omsättning, anställda, marknader, partners, budget) till `CompanyProfile`.
   Följdfrågorna mappar 1:1 till CRM-uppgifter.

## Implementerat kontra återstående arbete

Verifierat infört via PR #2–#7 och PR #4-merge `a84cd6e`:

- [x] Lokal demo-persistens för profiler, applications och webhooks (`data/runtime`).
- [x] Reminder-lista, ICS-surface och lokal webhook-dispatch med 429/5xx-retry — T-015.
  Audit #2 fann dock att ICS-eventdatum rekonstrueras en dag för sent; T-030 är P0-fix.
- [x] Agentkonsol, Strategen och aid-översikt.
- [x] Valfria `ScoreWeights` finns tekniskt, men outcome-kalibrering är fortfarande **PARTIAL**
  och T-018 är blockerad; runtime använder i dag vikterna inkonsekvent mellan surfaces.
- [x] Regionvillkor via strikt sträng-`eq` — T-019. Göteborgsexklusion är inte kodad enligt HD-005 Q6.
- [x] T-021:s två godkända septemberposter.
- [x] DK/NO/FI-källutredning och HD-012-beslut — T-020/T-023.
- [x] T-029:s fullmodellkrav (DKK/NOK, fail-closed monetära regler, IANA-window-zoner)
      MERGED via PR #8.
- [x] T-024 (PR #9) och T-036 (PR #11): båda nordiska batcherna är kodade och
      Human-granskade — katalogen har **22 poster** (16 SE/EU + 6 DK/NO/FI).
- [x] T-038: stängda fönster sorteras sist och rekommenderas aldrig som sökbara.
- [x] T-039: katalogvård är en rapport (`/v1/freshness`, `cli freshness`), inte en
      manuell punktinsats.

Canonical prioritering finns endast i `TASKS.md`:

- **T-024 DONE (PR #9) / T-036 DONE (PR #11):** båda nordiska batcherna är kodade,
  källdaterade och Human-granskade. Ytterligare nordiska rader (t.ex. regionala FI)
  kräver ny källutredning + nytt HD-beslut.
- **T-029 DONE (PR #8):** strukturerad DKK/NOK- och lokal profilekonomi, fail-closed
  monetära jämförelser och valfri window-tidszon.
- **T-031 DONE (PR #8):** validerad/versionerad runtime-state med atomiska skrivningar.
- **T-032 BLOCKED av HD-014:** outbound webhook-säkerhet (URL-policy, SSRF, idempotens)
  före produktionsbruk. Endast schemes-validering och timeout är på plats idag.
- **T-014 BLOCKED av HD-014:** riktig SalesOS host/CRM-kanal; dagens filstate är inte den integrationen.
- **T-016/T-017/T-018:** fler språk, AI-autofyll och outcome-kalibrering kräver fortsatt produkt-/databeslut.
