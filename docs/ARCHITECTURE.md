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
  ├── grants/<år>.json      katalogposter med behörighetsregler + källor
  └── companies/*.json      exempel-/kundprofiler

src/
  types.ts                  domäntyper (Grant, CompanyProfile, MatchResult, ...)
  i18n.ts                   delade UI-strängar (sv/en) + pick()
  catalog.ts                inläsning + validering av katalogen
  engine/
    deadlines.ts            ansökningsfönster → urgency (öppen/stänger om X dagar);
                            kalenderdatum i Europe/Stockholm (se DATA-MODEL.md)
    geo.ts                  namngivna landsmängder (EU, EEA, EUROSTARS,
                            HE_ASSOCIATED, INTERREG_OKS, ANY) — enda källan
    match.ts                regelutvärdering (hard/soft/unknown) → status + poäng;
                            implicit geografiregel + countIn/includesAny + boolesk eq
  application/
    draft.ts                genererar ansökningsutkast (markdown) per språk
  api/server.ts             fristående HTTP-API (node:http, CORS öppen)
  cli.ts                    kommandoradsgränssnitt
  index.ts                  publik exportsurface för inbäddning i SalesOS
```

## Matchningsflöde

```
CompanyProfile ──┐
                 ├─► matchGrants() ─► per bidrag:
Grant[] ─────────┘     0. implicit geografiregel (hård): grant.geography måste
                          täcka company.country; land saknas → unknown (inte fail)
                       1. utvärdera EligibilityRule[] mot profilfält (dot-path)
                          - värde saknas  → 'unknown' (äldre fälttyp → unknown,
                            aldrig 0/1-tvingning mot booleska regler)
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

Idéerna är nedbrutna till uppgifter i `TASKS.md` (alla BLOCKED utan ägare tills Human
prioriterar dem):

- **T-014** persistens för ansökningar/status per företag (kanal till SalesOS-data)
- **T-015** påminnelse/webhook när `daysToClose` passerar tröskel
- **T-016** fler länder/språk (`LocalizedText` är redo för fler nycklar än sv/en)
- **T-017** AI-autofyll av `CompanyProfile` från bolagsdata (Bolagsverket/UC)
- **T-018** kalibrering av poängvikter mot utfall (beviljad/avslag)
- **T-019** motorstöd för regionvillkor (skalär sträng-op — fynd D-12)
