# Arkitektur — @salesos/grants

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
  agents.ts                 orkestrering av sex specialistagenter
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
    ics.ts                  kalenderexport från closesOn (aldrig avrundad countdown)
    briefing.ts             talbar/skrivbar lägesbild
  application/
    draft.ts                genererar ansökningsutkast (markdown) per språk
  api/server.ts             HTTP-API + statiska filer (node:http, CORS öppen)
  api/static.ts             path-safe servering av web/
  cli.ts                    kommandoradsgränssnitt
  index.ts                  publik exportsurface för inbäddning i SalesOS
```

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
- [x] T-021:s två godkända septemberposter; katalogen har 16 poster.
- [x] DK/NO/FI-källutredning och HD-012-beslut — T-020/T-023.
- [x] T-029:s fullmodellkrav (DKK/NOK, fail-closed monetära regler, IANA-window-zoner)
      är MERGED via PR #8; katalogen har nu **20 poster** med T-024:s första nordiska
      batch: DK Innobooster, NO Innovasjonskontrakter + SkatteFUNN, FI Sprint.

Canonical prioritering finns endast i `TASKS.md`:

- **T-024 REVIEW:** första DK/NO/FI-katalograderna är kodade enligt HD-012-shortlisten
  och väntar på Human fakta-granskning i PR.
- **T-029 DONE (PR #8):** strukturerad DKK/NOK- och lokal profilekonomi, fail-closed
  monetära jämförelser och valfri window-tidszon.
- **T-014 BLOCKED av HD-014:** riktig SalesOS host/CRM-kanal; dagens filstate är inte den integrationen.
- **T-016/T-017/T-018:** fler språk, AI-autofyll och outcome-kalibrering kräver fortsatt produkt-/databeslut.
- **T-031/T-032:** runtime-durability respektive outbound webhook-säkerhet före produktionsbruk.
