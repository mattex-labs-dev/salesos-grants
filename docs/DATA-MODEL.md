# Datamodell — @salesos/grants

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
| `amount` | objekt | `{ min?, max?, currency, note? }` |
| `fundingRate` | 0–1 | Finansieringsgrad när den är fast (t.ex. 0.5) |
| `durationMonths` | objekt | `{ min?, max? }` |
| `applicationWindow` | objekt | `{ opens?, closes?, note? }` (ISO-datum — se datumsemantik nedan) |
| `recurring` | bool | Återkommer omgången? Påverkar meddelande när stängd |
| `eligibility` | EligibilityRule[] | Behörighetsregler (se nedan) |
| `bestFor`, `watchFor` | LocalizedText | När det passar / vad man ska kolla på |
| `fitTags` | string[] | Taggar som matchas mot företagets `projectTags` |
| `phase` | 1\|2\|3 | Redaktionell rekommendation: nu / i vinter / långsiktigt |
| `url`, `sources`, `checkedOn` | — | Officiell länk, källor och senaste kontroll datum |

#### Datumsemantik för `applicationWindow` (beslut 2026-09-05, T-002 / R-10)

`opens` och `closes` är **kalenderdatum i Europe/Stockholm** (bidragsgivarnas
tidszon): `opens` gäller från 00:00:00 Stockholm, `closes` till 23:59:59
Stockholm samma dag (svensk standard: "senast 23:59"). Motorn (`engine/deadlines.ts`)
räknar alltid i den zonen oavsett serverns process-`TZ` — samma `daysToClose` i
alla miljöer, verifierat via TZ-matrisen i T-002/T-004.

### EligibilityRule

| Fält | Beskrivning |
|---|---|
| `id` | Unik **inom bidraget** (dubbletter avvisas); bidrags-id är dessutom unikt mellan filer (`loadGrants` kastar) |
| `field` | Icke-tom dot-path i CompanyProfile. Special: `derived.revenueOrBalance` = max(revenue, balanceTotal) |
| `op` | `lte` \| `gte` \| `lt` \| `gt` \| `eq` \| `between` \| `exists` \| `countIn` \| `includesAny` (ogiltig op avvisas vid inläsning — P-6) |
| `value` | Operand för `eq` — **number \| boolean** (T-005, R-1); numerisk kortform för `lt/lte/gt/gte` |
| `min`/`max` | Numeriska gränser (`between` kräver båda) |
| `values` | `countIn`/`includesAny`: icke-tom array av ISO-landkoder eller namngivna mängder (`EU`, `EEA`, `EUROSTARS`, `HE_ASSOCIATED`, `INTERREG_OKS`, `ANY` — definieras i `src/engine/geo.ts` av T-006) |
| `excludeApplicantCountry` | `countIn`: räkna inte eget land (t.ex. "partner i annat programland"), boolean |
| `severity` | `hard` (avgör behörighet) \| `soft` (nedgraderar till conditional) |
| `label` | Lokaliserad beskrivning av kravet (`sv`+`en` krävs) — visas i UI/utkast |

`exists` är en ren **närvarokontroll** (fältet finns och är inte null); den säger
inget om innehåll (D-6). Frånvaro → `unknown` (inte fail).

### Validatorkontrakt (T-005: validator = typ = README)

`validateGrant(entry)` kastar `Error` med bidrags-id + fält i meddelandet när:
något obligatoriskt fält saknas/har fel typ (se Grant-tabellen ovan);
`type` ∉ GrantType; `phase` ∉ {1,2,3}; `sources` är tom; `checkedOn` inte är
en ISO-datum; en regel har okänd `op`, dubblett-`id`, tom `label`-sida eller
brister i op-kraven ovan. Dubbletter av `Grant.id` mellan filer avvisas av
`loadGrants()`. Negativa fall finns i `test/fixtures/invalid/` (katalogens
13 riktiga poster måste alltid passera oförändrade).

## CompanyProfile (företagsprofil)

Kärnfält: `id`, `name`, `country`, `region`, `employees`, `revenue`,
`balanceTotal`, `foundedYear`, `stateAidLast3Years`, `distributedProfits`,
`hasPrototype`, `trlEstimate`, `markets[]`, `partnersCountries[]`,
`consortiumSize`, `projectTags[]`.

Innehållsfält (används av utkastgeneratorn): `projectSummary`, `problemStatement`,
`innovation`, `euBenefit`, `proofPoints[]`, `kpis[]`, `partners[]`
(`{ name, country, role }`), `budget` (`{ totalSEK, requestedSEK, ownContributionSEK }`).

**Alla fält är valfria utom `id`, `name`, `country`.** Okända värden → regler blir
`unknown` → matchningen blir `needs-review` och kravet hamnar i `followUpQuestions`.

## MatchResult

```
{
  companyId, companyName, lang,
  matches: [ { grantId, status, score, urgency, ruleOutcomes[], recommendation, phase, grant } ],
  followUpQuestions: [ { sv, en } ]
}
```

Status: `eligible` (sök nu) · `conditional` (sök efter justering) ·
`needs-review` (kontrollera behörighet) · `ineligible` (passar ej).
Sortering: statusrank → phase → score.
