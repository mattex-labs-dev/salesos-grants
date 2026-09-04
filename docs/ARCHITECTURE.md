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
    deadlines.ts            ansökningsfönster → urgency (öppen/stänger om X dagar)
    match.ts                regelutvärdering (hard/soft/unknown) → status + poäng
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
Grant[] ─────────┘     1. utvärdera EligibilityRule[] mot profilfält (dot-path)
                          - värde saknas  → 'unknown'
                          - hard + fail   → ineligible
                          - hard + unknown→ needs-review
                          - soft + fail   → conditional
                       2. poäng = 60 + taggöverlapp (max +20) ± regelresultat
                       3. urgency från applicationWindow (öppen/stängd/återkommande)
                    ─► sorterat MatchResult + följdfrågor (unknown-regler)
```

### Designbeslut: okänt ≠ godkänt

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

- Persistens: ansökningar och status per företag (kanal till SalesOS-data)
- Påminnelser: webhook när `daysToClose` under tröskel
- Fler länder/språk: LocalizedText är redo för fler nycklar än sv/en
- AI-stöd: auto-fyllnad av `CompanyProfile` från bolagsdata (t.ex. Bolagsverket/UC)
- Utvärdering: lär poängvikter från utfall (beviljad/avslag)
