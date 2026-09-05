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
| `applicationWindow` | objekt | `{ opens?, closes?, note? }` (ISO-datum) |
| `recurring` | bool | Återkommer omgången? Påverkar meddelande när stängd |
| `eligibility` | EligibilityRule[] | Behörighetsregler (se nedan) |
| `bestFor`, `watchFor` | LocalizedText | När det passar / vad man ska kolla på |
| `fitTags` | string[] | Taggar som matchas mot företagets `projectTags` |
| `phase` | 1\|2\|3 | Redaktionell rekommendation: nu / i vinter / långsiktigt |
| `url`, `sources`, `checkedOn` | — | Officiell länk, källor och senaste kontroll datum |

### EligibilityRule

| Fält | Beskrivning |
|---|---|
| `id` | Unik inom bidraget |
| `field` | Dot-path i CompanyProfile. Special: `derived.revenueOrBalance` = max(revenue, balanceTotal) |
| `op` | `lte` \| `gte` \| `lt` \| `gt` \| `eq` \| `between` \| `exists` |
| `value`/`min`/`max` | Tröskelvärden (belopp i SEK om ej annat anges) |
| `severity` | `hard` (avgör behörighet) \| `soft` (nedgraderar till conditional) |
| `label` | Lokaliserad beskrivning av kravet — visas i UI/utkast |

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

## ApplicationRecord (pipeline)

Sparad under `data/runtime/state.json` (gitignore). En rad per företag × bidrag.

Status: `identified` · `reviewing` · `drafting` · `submitted` · `awarded` ·
`rejected` · `withdrawn`.

## CompletenessReport

0–100 hur ifylld profilen är för matchning och utkast. Saknade fält har
`impact`: `hard` (styr behörighet), `soft`, `content` (utkastkvalitet).

## OrchestrationResult

Ett anrop (`orchestrate` / `GET /v1/orchestrate`) som samlar matchning,
kompletthet, deadlines, briefing och nästa steg från de sex agenterna.
