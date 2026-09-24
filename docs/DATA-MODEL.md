# Datamodell — @salesos/grants

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-11 (T-038 sortering, T-039 freshness-kontrakt)

Allt innehåll ligger som JSON under `data/`. Fält med text är tvåspråkiga:
`{ "sv": "...", "en": "..." }`.

## Grant (katalogpost)

| Fält | Typ | Beskrivning |
|---|---|---|
| `id` | string | Stabil identifierare, t.ex. `vinnova-innovativa-startups-2026` |
| `provider` | string | Bidragsgivare/program |
| `name`, `summary` | LocalizedText | Namn och sammanfattning (sv/en) |
| `type` | enum | `national` \| `eu` \| `regional` \| `tax` \| `advisory` |
| `geography` | string[] | Omfattning, t.ex. `["SE"]`, `["EU"]`, `["SE","DK","NO"]` |
| `amount` | objekt | `{ min?, max?, currency, note? }`; valuta är `SEK|EUR|DKK|NOK` |
| `fundingRate` | 0–1 | Finansieringsgrad när den är fast (t.ex. 0.5) |
| `durationMonths` | objekt | `{ min?, max? }` |
| `applicationWindow` | objekt | `{ opens?, closes?, timeZone?, note? }` (ISO-datum + valfri IANA-zon — se nedan) |
| `recurring` | bool | Återkommer omgången? Påverkar meddelande när stängd |
| `eligibility` | EligibilityRule[] | Behörighetsregler (se nedan) |
| `bestFor`, `watchFor` | LocalizedText | När det passar / vad man ska kolla på |
| `fitTags` | string[] | Taggar som matchas mot företagets `projectTags` |
| `phase` | 1\|2\|3 | Redaktionell rekommendation: nu / i vinter / långsiktigt |
| `url`, `sources`, `checkedOn` | — | Officiell länk, källor och senaste kontroll datum |

#### Katalogfil-layout (HD-012 / T-024)

`data/grants/` läses i sin helhet: `2026.json` behåller svenska nationella/regionala
poster **och** delade EU-program; nationella per-land-poster ligger i
`dk-2026.json`, `no-2026.json` och `fi-2026.json`. Delade EU-program (Eurostars,
EIC, Horisont m.fl.) dupliceras aldrig till landfiler. `loadGrants()` validerar
varje rad och kräver unika `id` mellan alla filer. Landfilerna använder strukturerade
lokala valutor (`amount.currency` = `DKK`/`NOK`), valuta-taggade monetära regler
mot `localFinancials` och per-fönster IANA-zoner (`Europe/Copenhagen`,
`Europe/Oslo`, `Europe/Helsinki`) — aldrig FX-omräkning eller note-only-genvägar.

#### Datumsemantik för `applicationWindow` (T-002 / T-029 / R-10)

`opens` och `closes` är **kalenderdatum i fönstrets lokala tidszon**: `opens`
gäller från 00:00:00 och `closes` till 23:59:59 (samma gräns som före T-029).
`timeZone` är en valfri,
validator-kontrollerad IANA-identifierare, t.ex. `Europe/Helsinki`,
`Europe/Copenhagen` eller `Europe/Oslo`. När den utelämnas gäller
`Europe/Stockholm`, så alla befintliga poster behåller exakt tidigare semantik.
Motorn (`engine/deadlines.ts` + `timezones.ts`) använder aldrig serverns process-`TZ`;
resultaten verifieras i UTC, Stockholm, Auckland och båda extrema fasta zonerna.

### EligibilityRule

| Fält | Beskrivning |
|---|---|
| `id` | Unik **inom bidraget** (dubbletter avvisas); bidrags-id är dessutom unikt mellan filer (`loadGrants` kastar) |
| `field` | Icke-tom dot-path i CompanyProfile. Special: `derived.revenueOrBalance` = max(revenue, balanceTotal) |
| `op` | `lte` \| `gte` \| `lt` \| `gt` \| `eq` \| `between` \| `exists` \| `countIn` \| `includesAny` (ogiltig op avvisas vid inläsning — P-6) |
| `value` | Operand för `eq` — **number \| boolean \| string** (T-005/R-1 + T-019); numerisk kortform för `lt/lte/gt/gte` |
| `currency` | Valfri `SEK|EUR|DKK|NOK` endast på monetärt fält + numerisk op. Utelämnat monetärt regelvärde har legacy-SEK-semantik. |
| `min`/`max` | Numeriska gränser (`between` kräver båda) |
| `values` | `countIn`/`includesAny`: icke-tom array av ISO-landkoder eller namngivna mängder (`EU`, `EEA`, `EUROSTARS`, `HE_ASSOCIATED`, `INTERREG_OKS`, `ANY` — underhålls i `src/engine/geo.ts`, se Mängdsemantik nedan) |
| `excludeApplicantCountry` | `countIn`: räkna inte eget land (t.ex. "partner i annat programland"), boolean |
| `severity` | `hard` (avgör behörighet) \| `soft` (nedgraderar till conditional) |
| `label` | Lokaliserad beskrivning av kravet (`sv`+`en` krävs) — visas i UI/utkast |

`exists` är en ren **närvarokontroll** (fältet finns och är inte null); den säger
inget om innehåll (D-6). Frånvaro → `unknown` (inte fail).

### Operatörsemantik (T-006/T-019)

- **`eq` är strikt (`===`) för number, boolean och string.** En regel med boolean-värde
  matchar bara boolean-fält, en numerisk regel bara number-fält och en strängregel bara
  string-fält. Typmismatch eller saknat fält ger `unknown` — **ingen 0/1-tvingning**,
  trimning, case-folding eller synonymmatchning (R-1/T-019).
- **Monetära jämförelser är valuta-strikta.** Kända fält är `revenue`,
  `balanceTotal`, `stateAidLast3Years`, `derived.revenueOrBalance` och de kanoniska
  `budget.total|requested|ownContribution`. Regeln läser bara ett profilblock med
  samma valuta. Saknat eller motsatt block → `unknown`; motorn utför aldrig FX.
  För bakåtkompatibilitet betyder en monetär regel utan `currency` SEK.
- **`countIn` / `includesAny`** kräver att profilfältet är en array; annars
  `unknown`. `values` expanderas via geo.ts (ISO-koder + mängdnamn blandas fritt).
  `excludeApplicantCountry: true` filtrerar eget land **före** räkning
  (tyst bortfall — kräver inget nytt profilfält). Regeln räknar **distinkta**
  träffar; `countIn` pass när antal ≥ `min` (default 1), `includesAny` ≥ 1.
  `ANY` är särbehandlad: varje landtoken i listan räknas (icke-tom lista räcker).

### Regionvillkor (T-019)

Regionvillkor kodas som vanliga `EligibilityRule`-poster med `field: "region"`,
`op: "eq"` och ett exakt strängvärde, t.ex. `"Västra Götaland"`. Regeln kan vara
`hard`: fel region gör bidraget `ineligible`, saknad region gör det `needs-review`.
VGR-checkarna använder detta för arbetsställe i Västra Götaland. Göteborgsområdets
äldre exklusionsnotis är inte kodad: 2026-sidan nämner den inte (HD-005 Q6,
2026-09-07). En notis ligger i båda VGR-posternas `watchFor`; verifiera vid ansökan.

### Implicit geografiregel (T-006)

Varje bidrag får en syntetisk **hård** regel med id `geography`:
`grant.geography` måste täcka `company.country` (samma mängdexpansion som ovan).
Saknas `company.country` blir utfallet `unknown` (→ följdfråga — aldrig ett
falskt avslag, R-2). Regeln syns i `ruleOutcomes` och driver status enligt
hård-regel-semantiken — ett geografi-fail överrider missade mjuka krav.

### Validatorkontrakt (T-005/T-033: validator = typ = README)

`validateGrant(entry)` kastar `Error` med bidrags-id + fält i meddelandet när något
obligatoriskt fält saknas eller har fel typ (se Grant-tabellen ovan). Därutöver gäller:

- `url` och varje `sources[]` är absoluta HTTP(S)-URL:er utan inbäddade credentials;
  `checkedOn`, `opens` och `closes` är verkliga ISO-kalenderdatum, inte bara regexträffar.
- `geography` och set-reglers `values` innehåller exakt ISO alpha-2-format eller ett
  namn definierat i `src/engine/geo.ts`; påhittade setnamn accepteras inte.
- `amount`, `durationMonths` och `applicationWindow` är objekt när de finns. Belopp är
  ändliga och ≥0; varaktighet är ändlig och >0; båda intervallen kräver `min <= max`.
  Fönster kräver `opens <= closes`; frivilliga `note` kräver icke-tom sv+en.
- `fundingRate` är ändligt inom 0–1, `recurring` är boolean och fönstrets `timeZone`
  är en IANA-zon.
- Regel-id är unika inom posten; op-specifika operandtyper/ranges valideras. `between`
  kräver ordnat intervall, `countIn.min` är heltal ≥1, `excludeApplicantCountry` hör
  endast till `countIn`, och valuta-tagged `eq` kräver ett numeriskt värde.
- Valuta avvisas utanför den gemensamma enumen eller på icke-monetär/icke-numerisk regel.
  Dubbletter av `Grant.id` mellan filer avvisas av `loadGrants()`.

Negativa fixtures och T-033:s tabellmatris ligger i `test/fixtures/invalid/` respektive
`test/catalog-validation.test.mjs`. Katalogtesten låser unika och etablerade id:n samt
en historisk miniminivå — inte ett exakt totalantal som måste ändras när en korrekt
post läggs till.

## CompanyProfile (företagsprofil)

Kärnfält: `id`, `name`, `country`, `region`, `employees`, `revenue`,
`balanceTotal`, `foundedYear`, `stateAidLast3Years`, `distributedProfits`,
`hasPrototype`, `trlEstimate`, `markets[]`, `partnersCountries[]`,
`consortiumSize`, `projectTags[]`. De befintliga top-level-fälten `revenue`,
`balanceTotal` och `stateAidLast3Years` är uttryckligen SEK.

Icke-SEK eller ett kanoniskt lokalt finansblock anges additivt som:

```json
{
  "localFinancials": {
    "currency": "DKK",
    "revenue": 12000000,
    "balanceTotal": 7000000,
    "stateAidLast3Years": 500000,
    "budget": { "total": 2000000, "requested": 1000000, "ownContribution": 1000000 }
  }
}
```

`currency` använder samma `SEK|EUR|DKK|NOK` som katalogen. Ingen växelkurs lagras
eller antas. Vid samma valuta prioriterar regelmotorn ett angivet lokalt värde och
faller därefter tillbaka på legacy-SEK-fält när regeln gäller SEK.

Innehållsfält (används av utkastgeneratorn): `projectSummary`, `problemStatement`,
`innovation`, `euBenefit`, `proofPoints[]`, `kpis[]`, `partners[]`
(`{ name, country, role }`), `budget` (`{ totalSEK, requestedSEK, ownContributionSEK }`).
Utkast använder `localFinancials.budget` när det är ifyllt och varnar för övertrasserad
bidragsram endast när budget och ram har samma valuta.

**Alla fält är valfria utom `id`, `name`, `country`.** Okända värden → regler blir
`unknown` → matchningen blir `needs-review` och kravet hamnar i `followUpQuestions`.

## MatchResult

```
{
  companyId, companyName, lang,
  matches: [ { grantId, status, score, urgency, ruleOutcomes[], recommendation,
               phase, unknownSoftRules, grant } ],
  followUpQuestions: [ { sv, en } ]
}
```

Status: `eligible` (sök nu) · `conditional` (sök efter justering) ·
`needs-review` (kontrollera behörighet) · `ineligible` (passar ej).

Sortering (T-038): statusrank → **fönsterstatus** → phase → score.
Fönsterstatus: `öppet/löpande` (0) → `öppnar senare` (1) → `stängt` (2).
Ett stängt fönster (`closes` passerat) kan inte sökas och rangordnas därför
alltid under poster som går att skicka i dag. `recommendation` speglar samma
tillstånd: ”Sök”, ”Förbered ansökan” respektive ”fönstret är stängt”.

`unknownSoftRules` (T-006/R-4): antal mjuka regler med utfall `unknown` — en yta
kan visa "behörig med reservation" utan att tolka `ruleOutcomes`. Status påverkas
medvetet inte av räknaren (osäkerheten syns redan via följdfrågorna);
motiveringen står i `docs/ARCHITECTURE.md`. `recommendation` byggs per språk i
respektive språk (R-5) — `sv` och `en` är aldrig samma sträng.

## DeadlineReminder och ICS

`listDeadlines()` och `/v1/reminders` returnerar bland annat `daysToClose` för
mänsklig nedräkning samt `closesOn` för det exakta kalenderdatumet från
`Grant.applicationWindow.closes`. `daysToClose` är avrundat uppåt och får därför
inte användas för att rekonstruera ett datum. `toIcs()` och `/v1/calendar.ics`
använder `closesOn` direkt (T-030); handbyggda äldre reminders utan fältet behåller
en bakåtkompatibel countdown-fallback.

### Namngivna landsmängder (`src/engine/geo.ts`)

| Mängd | Innehåll | Källa (hämtad) |
|---|---|---|
| `EU` | 27 medlemsstater | europa.eu |
| `EEA` | EU + IS/LI/NO | EES-avtalet |
| `INTERREG_OKS` | SE, DK, NO | interreg-oks.eu programområde (SE) |
| `EUROSTARS` | 37 deltagarländer | eurekanetwork.org, Call 11 (2026-09-05) |
| `HE_ASSOCIATED` | 23 associerade länder; CA/NZ/KR/JP endast pelare II-tyckning — se kommentarerna i geo.ts | Horizon Europe F&T Portal (2026-09-05) |
| `ANY` | matchar varje landtoken (implicerar icke-tom lista) | — |

Varje mängd bär källa + hämtdatum som kommentar i koden — geo.ts är den enda
källan (R-8). Vid uppdatering av en mängd: kör hela testsviten (mängdbindningarna
i T-006:s probes bryter om en mängd krymper under de använda koderna).

## FreshnessReport (T-039)

`GET /v1/freshness?days=90` och `cli freshness` returnerar endast rader som
behöver åtgärd, sorterade värst först (`dead` → `closed` → `stale`):

```
{ now, grants, staleAfterDays, healthy,
  rows:   [ { grantId, name, provider, type, url, checkedOn, ageDays,
              stale, windowClosed, closesOn, recurring, dead, sources } ],
  stale:  [ ... ], closed: [ ... ], dead: [ ... ],
  summary: { sv, en } }
```

- `ageDays` = hela dygn sedan `checkedOn`, beräknat i UTC (process-TZ-oberoende).
- `windowClosed` = `closes` passerat i fönstrets IANA-zon (samma funktion som
  sorteringen i `match` använder).
- `dead` = `windowClosed && !recurring` — kan inte öppnas igen utan ny källdata.
- `healthy + rows.length === grants`. Rapporten skriver aldrig data.

## RuntimeState v1 och ApplicationRecord (pipeline)

Lokal/demo-state sparas under `data/runtime/state.json` (gitignore), eller katalogen
i `SALESOS_GRANTS_RUNTIME_DIR`:

```json
{
  "version": 1,
  "companies": [],
  "applications": [],
  "webhooks": []
}
```

Äldre state med samma tre arrayer men utan `version` accepteras som v0 och normaliseras
till v1 vid nästa mutation. Rot, arrayer, obligatoriska postfält, id-unikhet och unik
`companyId + grantId` valideras. Malformed JSON, partial state och okänd version kastar
`RuntimeStateError`; de får aldrig ge tre tomma arrayer.

Skrivprotokollet låser hela read-modify-write-transaktionen, skriver unik tempfil med
`fsync`, kopierar den validerade primärversionen atomiskt till `state.json.bak` och gör
atomisk rename. Runtime-katalogen skapas/tightas till `0700`; state- och backup-filer
skrivs med `0600`, så ett persistent volume med för vida initiala rättigheter inte
lämnar lokala profiler läsbara för andra användare.
Misslyckad validering/skrivning före rename lämnar primärfilen intakt. `recoverRuntime()`
återställer explicit en validerad backup endast när primärfilen saknas eller är ogiltig.
Vanlig läsning skapar varken runtime-katalog eller fil.

`ApplicationRecord` har en rad per företag × bidrag. Status: `identified` · `reviewing` ·
`drafting` · `submitted` · `awarded` · `rejected` · `withdrawn`.

## CompletenessReport

0–100 hur ifylld profilen är för matchning och utkast. Saknade fält har
`impact`: `hard` (styr behörighet), `soft`, `content` (utkastkvalitet).

## OrchestrationResult

Ett anrop (`orchestrate` / `GET /v1/orchestrate`) som samlar matchning,
kompletthet, deadlines, briefing och nästa steg från de sex agenterna.
