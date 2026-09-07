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
  catalog.ts                inläsning + validering av katalogen
  persist.ts                JSON-lager för företag, pipeline, webhooks
  agents.ts                 orkestrering av sex specialistagenter
  engine/
    deadlines.ts            ansökningsfönster → urgency (öppen/stänger om X dagar);
                            kalenderdatum i Europe/Stockholm (se DATA-MODEL.md)
    geo.ts                  namngivna landsmängder (EU, EEA, EUROSTARS,
                            HE_ASSOCIATED, INTERREG_OKS, ANY) — enda källan
    match.ts                regelutvärdering (hard/soft/unknown) → status + poäng;
                            implicit geografiregel + region-eq + countIn/includesAny +
                            strikt eq för boolean/number/string (ingen 0/1-tvingning);
                            valfria ScoreWeights (samma beteende när de utelämnas)
    completeness.ts         profilkompletthet 0–100 + saknade fält
    reminders.ts            deadlines inom N dagar
    briefing.ts             talbar/skrivbar lägesbild
  application/
    draft.ts                genererar ansökningsutkast (markdown) per språk
  api/server.ts             HTTP-API + statiska filer (node:http, CORS öppen)
  api/static.ts             path-safe servering av web/
  cli.ts                    kommandoradsgränssnitt
  index.ts                  publik exportsurface för inbäddning i SalesOS
```

## Agentkonsolen

Sex samverkande agenter, samma kärna som biblioteket:

| Agent | UI | Uppgift |
|---|---|---|
| Översikten / Command | `#/` | KPI, nästa steg, briefing |
| Kartläggaren / Mapper | `#/catalog` | katalog, filter, källor |
| Matcharen / Matcher | `#/match` | hard/soft/unknown mot profil |
| Skrivaren / Writer | `#/draft` | masterutkast per språk |
| Bevakaren / Watcher | `#/watch` | daysToClose, påminnelser |
| Pipen / Pipeline | `#/pipeline` | ansökningsstatus per företag × bidrag |

`orchestrate(company, grants, lang)` kör match + completeness + reminders + briefing + next-actions i ett anrop (`GET /v1/orchestrate`).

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

Om ett krav inte kan utvärderas (värde saknas i profilen) statusas matchningen som
`needs-review` och kravet lyfts som **följdfråga** i resultatet. Det gör modulen
användbar direkt i kunddialogen: SalesOS kan skapa uppgifter av följdfrågorna.

## Integrationspunkter mot SalesOS

1. **In-process**: `import { matchGrants, generateDraft }` – lägst latens.
2. **HTTP**: kör `npm start` som sidotjänst; SalesOS anropar `/v1/match` och `/v1/draft`.
   CORS är öppen; lägg reverse proxy/di i produktion.
3. **Data-synk**: företagsprofiler kan serialiseras från SalesOS CRM-fält
   (omsättning, anställda, marknader, partners, budget) till `CompanyProfile`.
   Följdfrågorna mappar 1:1 till CRM-uppgifter.

## Framtida utbyggnad (roadmap)

Infört i kodbasen via PR #2/PR #3 och T-019 — motsvarande tasks speglas i TASKS.md:

- [x] Persistens: ansökningar och status per företag (`data/runtime`) — T-014
- [x] Påminnelser: `/v1/reminders` + ICS + webhook-dispatch (`dryRun` default; 429/5xx retry lokalt) — T-015
- [x] Agentkonsol + Strategen (fas 1–3) · [x] De minimis-utrymme (2 Mkr SE / 300 k€ EU)
- [x] Poängvikter (ScoreWeights-parametrar) — T-018
- [x] Motorstöd för regionvillkor via strikt sträng-`eq` — T-019 (Göteborg-exklusion är inte kodad: saknas på 2026-sidan enligt HD-005 Q6)

Återstående idéer är nedbrutna till uppgifter i `TASKS.md` (BLOCKED utan ägare tills
Human prioriterar dem):

- **T-016** fler *språk* (`LocalizedText` är redo för fler nycklar än sv/en) — inte samma sak som landkataloger
- **T-017** AI-autofyll av `CompanyProfile` från bolagsdata (Bolagsverket/UC)
- **T-020 / D11** nordiska landkataloger DK/NO/FI — utredningsupplägg och danskt källblad finns i `docs/design/`; framtida kodning gated av HD-012
- **T-021** September 2026 SE/EU-katalogutökning — två källsatta poster ligger i PR #4
