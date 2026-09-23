# D11 — Katalogutredning DK / NO / FI (v1)

> **HISTORICAL PLAN / PARTIALLY OUTDATED.** WP0–WP4 är genomförda och HD-012 är beslutad.
> Gamla task-id:n, grant counts och note-only-defaults här är evidens från planeringstillfället;
> canonical fortsättning är T-029 → T-024 i `TASKS.md`.

_Utredningsupplägg. Inga bidragsposter kodas i `data/` i denna leverans.
Inga belopp, datum eller behörighetsgränser här är katalogfakta — de får inte
kopieras in i `data/grants/` förrän Human bekräftat dem i en HD-rad (samma
protokoll som HD-005)._

Hämtad: **2026-09-06**. Ägare: Arena-session `01a07461` på explicit Human-order
«kör nästa». Task: **T-020**. Gating: **HD-012**.

---

## 0. Vad D11 är (och inte är)

| D11 är | D11 är inte |
|---|---|
| Källutredning per land + filkonvention för nordiska kataloger | Att hitta på villkor, belopp eller deadlines |
| Samma `Grant`-schema som SE/EU-katalogen, inkl. `sources[]` ≥ 1 och `checkedOn` | Ett tredje katalogspråk (`da`/`nb`/`fi`) — det är **T-016** |
| Separata filer `data/grants/<land>-<år>.json` | Duplicering av Eurostars / EIC / Horisont / DIGITAL som redan ligger i `2026.json` |
| Ett Human-beslut (HD-012) **före** första kodade posten | Att «rätta» NORSIS — det fanns inget att rätta (se §4.2) |

T-016 («More countries/languages») förblir BLOCKED: den handlar om
`LocalizedText` bortom sv/en. D11-katalogcopy är **sv + en**, även för
danska/norska/finska instrument.

---

## 1. Bindande kontrakt (redan i koden)

Motorn behöver **ingen kodändring** för att läsa flera katalogfiler.

- `loadGrants()` läser **alla** `data/grants/*.json` (array eller `{ grants: [...] }`),
  validerar varje post, avvisar dubblett-`id` mellan filer.
- Obligatoriskt per post (T-005): `id`, `provider`, `name{sv,en}`, `summary{sv,en}`,
  `type ∈ national|eu|regional|tax|advisory`, `geography[]`, `eligibility[]`,
  `bestFor{sv,en}`, `watchFor{sv,en}`, `fitTags[]`, `phase ∈ {1,2,3}`, `url`,
  `sources[]` (≥ 1 URL), `checkedOn` (ISO-datum).
- Implicit geografiregel (T-006): `grant.geography` måste täcka `company.country`.
  Ett DK-bolag blir redan `ineligible` på rena `[SE]`-poster. Nya DK-poster med
  `geography: ["DK"]` syns alltså bara för danska profiler — SE-kunder påverkas inte.
- `amount.currency` är idag **bara `SEK | EUR`**. DKK/NOK avvisas av validatorn.
- Deadline-motorn tolkar `applicationWindow` som kalenderdatum i **Europe/Stockholm**.

README säger fortfarande `data/grants/<år>.json`; koden läser `*.json`. Filkonventionen
nedan är den som D11 inför — README/ARCHITECTURE uppdateras i kodnings-PR:n, inte här.

### Föreslagen fillayout

```
data/grants/
  2026.json          # SE-nationella + delade EU-program (16 poster efter PR #4)
  dk-2026.json       # DK-nationella / regionala / skatt  (tom tills HD-012 + källblad)
  no-2026.json       # NO-nationella / regionala / skatt
  fi-2026.json       # FI-nationella / regionala / skatt
```

ISO-alpha-2 i filnamnet (`dk`/`no`/`fi`), år = katalogårgång. Delade EU-program
stannar i `2026.json` (se §5). Omnamn `2026.json` → `se-2026.json` är ett separat
Human-val (HD-012 Q1) — görs inte i smyg.

---

## 2. Metod (samma som HD-005)

En post får **inte** landa i `data/` förrän raden nedan är ifylld och Human har
skrivit ✔.

| # | Steg | Vem |
|---|---|---|
| 1 | Identifiera **primär** officiell sida (bidragsgivaren, inte konsultblogg) | agent |
| 2 | Hämta sidan. Spara URL + hämtningsdatum. Citera villkor med källa | agent |
| 3 | Fyll källblad (§6-mall): kandidat → primärkälla → luckor → rekommenderad kodning | agent |
| 4 | Human ✔ per rad (HD-012 följd, eller ny HD-rad per land) | Human |
| 5 | Först då: skriv posten med `sources[]` + `checkedOn` = hämtningsdatum, sv/en | agent |

**Primärkälla** = bidragsgivarens egen utlysning/regeltext. Sekundärkällor
(konsulter, «guider», nyhetsbrev) får bara användas för att *hitta* URL:en.
Sekundärkällor som **inte** får bli `sources[]`: nordicinnovators.*, igaidi.no,
pwc.dk-artiklar, tilskudd.ai, vitandi.no, shifter.no.

**Fail-closed:** saknas primärsida → posten kodas inte. Luckan dokumenteras.
Agenten «rättar» aldrig ett belopp mot en sekundärkälla.

**Språk i katalogen:** `name`/`summary`/`label`/`bestFor`/`watchFor` skrivs på
svenska och engelska (översättning av den officiella texten, inte ny sak).
Originalspråk (da/nb/fi) hör hemma i `sources[]`-URL:en, inte som extra nycklar.

---

## 3. Källkarta — kandidatportaler (inte katalogfakta)

Status per URL: **portal bekräftad som kandidat** 2026-09-06 via webbsökning.
Sidorna är **inte** genomlästa mot HD-005-protokollet. Inga tal härifrån får
kopieras till `data/`.

### 3.1 Danmark

| Roll | Kandidat-URL | Kommentar (att verifiera) |
|---|---|---|
| Nationell FoU-fond | https://innovationsfonden.dk | Innobooster publicerar 2026-omgångar på fondens egen sida — **första DK-kandidaten** att källbladsa |
| Officiell företagshub | https://virksomhedsguiden.dk | Motsvarar ungefär verksamt.se; listar tillskud/​ydelser. Bra *index*, inte alltid primärregel |
| Digitaliseringsvouchers | https://erhvervsstyrelsen.dk · smvdigital.dk | SMV:Digital har historiskt funnits; **2026-öppen pulje måste bekräftas på primärsida** (äldre pressmeddelanden räcker inte) |
| Export/investering | https://eifo.dk | EIFO = lån/garantier mer än bidrag. Typ `advisory` eller utelämna (jfr Almi) |
| Eurostars DK | innovationsfonden.dk (nationell kontakt) | Programmet självt ligger redan i `2026.json` med `geography: ["EU"]` |
| EU-regionalt DK | https://udviklingidanmark.erhvervsstyrelsen.dk | ERUF/decentrale puljer — ofta projektägare ≠ enskilt SMF (samma fälla som svenska Tillväxtverket) |

**Lucka:** ingen enda «katalog-API» för alla DK-stöd hittad. Virksomhedsguiden är
närmaste index. Innobooster är den enda 2026-nationella SMF-FoU-utlysningen som
syns tydligt på primärdomän i denna spaning.

### 3.2 Norge

| Roll | Kandidat-URL | Kommentar (att verifiera) |
|---|---|---|
| Primär SMF-finansiär | https://www.innovasjonnorge.no | Tilskudd + lån; 2026-ramar omtalas på deras egna sidor. **Första NO-kandidaten** |
| Forskningsråd | https://www.forskningsradet.no | IPN-utlysningar 2026 (näringslivet) — primär |
| Skatteincitament | https://www.skattefunn.no · skatteetaten.no | SkatteFUNN = `type: tax` (norska FoU-avdraget). Satser 2026 måste tas från Skatteetaten/Forskningsrådet, **inte** från vitandi.no/tilskudd.ai |
| Officiellt index | https://info.altinn.no/starte-og-drive/stotteordninger/ | Altinn-översikt över støtteordninger |
| Energi | https://www.enova.no | Bara om kunden är energi/industri — i annat fall utelämna i första batch |
| Eurostars NO | forskningsradet.no | Samma EU-post som idag; ev. nationell medfinansieringsnot |

**NORSIS / NorSIS — stängd som källa.** Norsk senter for informasjonssikring
(NorSIS) är ett informationssäkerhetscentrum, 2023 överfört till Nasjonal
sikkerhetsmyndighet (NSM). Det är **inte** en bidragsgivare för SMF och har
ingen utlysningskatalog. Tidigare spaning («inga källfördringar för
NORSIS/norska») bekräftas: det fanns inget att fördra. Norska poster ska
hämtas från Innovasjon Norge / Forskningsrådet / SkatteFUNN, inte från NorSIS.

### 3.3 Finland

| Roll | Kandidat-URL | Kommentar (att verifiera) |
|---|---|---|
| Primär innovationsfinansiär | https://www.businessfinland.fi | Egna 2026-nyheter beskriver omgörning av finansieringstjänster (Tempo stängd; Sprint som ny småbolagsutlysning). **Första FI-kandidaten** — läs utlysningstexten, inte nyheten, före kodning |
| Regional företagsstöd | https://elinvoimakeskus.fi | «Yrityksen kehittämisavustus»; 2026-hakuperioder syns på myndighetssidan. Bekräfta namnbyte ELY → elinvoimakeskus mot primärsida innan `provider` skrivs |
| Lån/borgen | https://www.finnvera.fi | Finnvera ≈ Almi-lån. Typ `advisory` eller utelämna i första batch |
| Eurostars FI | businessfinland.fi | Samma EU-post som idag |

**Lucka:** Tempo-programmet som äldre guider nämner ska **inte** kodas — BF:s
egen 2026-text säger att Tempo inte öppnar igen. Sprint (om den öppnat) är den
relevanta efterträdaren, villkor enbart från call-sidan.

### 3.4 EU (redan i katalogen — duplicera inte)

Redan i `data/grants/2026.json` med `geography` som täcker DK (EU), FI (EU) och
NO (EEA / HE_ASSOCIATED / EUROSTARS):

`eurostars`, `eic-accelerator`, `eu-digital-programme`, `horizon-europe`,
`edih-sverige` (den sista är SE-hubbar — **inte** automatiskt DK/NO/FI).

D11-landfiler lägger **inte** in parallella Eurostars/Horisont-poster. Nationell
medfinansiering (Innovationsfonden / Forskningsrådet / Business Finland) kan
nämnas i `watchFor` på den befintliga EU-posten, eller som separat
`type: national`-rad *om* det är ett eget sökbart instrument med egen URL.
Det avgörs per källblad, inte här.

`edih-sverige` förblir SE. EDIH-hubbar i DK/NO/FI är egna poster om/när
primärkatalog (european-digital-innovation-hubs.ec.europa.eu) + nationell sida
bekräftas.

---

## 4. Schema-luckor som måste beslutas innan kodning (HD-012)

| # | Lucka | Risk om vi kodar ändå | Rekommenderad default |
|---|---|---|---|
| Q1 | Filnamn för SE-katalogen | Breaking change för den som pekar på `2026.json` | Behåll `2026.json`; lägg till `dk\|no\|fi-2026.json` |
| Q2 | `amount.currency` ∈ {SEK, EUR} | DKK/NOK-poster avvisas, eller vi ljuger med EUR | Utöka enum till `DKK \| NOK` i en **senare** schema-PR. Tills dess: belopp i `amount.note` (sv/en) + `currency: EUR` **endast** när källan själv anger euro. **Inga påhittade FX-omräkningar.** |
| Q3 | Profilfält är SEK (`revenue`, `budget.*SEK`, de minimis) | DK/NO-trösklar i DKK/NOK kan inte prövas maskinellt | Första batchen: trösklar som **text i `watchFor`**, inga påhittade `lte` mot SEK-fält. Maskinell valuta kommer i egen uppgift |
| Q4 | Deadline-zon = Europe/Stockholm | FI (Europe/Helsinki, UTC+2/+3) kan få `daysToClose` ±1 | DK/NO samma offset som Stockholm året om (CET/CEST). FI: dokumentera i `applicationWindow.note`; **ändra inte motorn** utan HD |
| Q5 | Testet `grants.length === 14` i `test/catalog.test.mjs` | Första riktiga posten river CI | I kodnings-PR:n: `>= 14` + landfilerna tomma-ok; lås inte ett nytt exakt tal |
| Q6 | Första kodningsbatch | För bred katalog = ohållbar `checkedOn`-skuld | Max **tre flaggskepp per land** efter källblad + Human ✔: DK Innobooster; NO Innovasjon Norge-innovasjonstilskudd + SkatteFUNN; FI Business Finland Sprint *eller* R&D (det som primärsidan faktiskt har öppen) |

Q2/Q3 tillsammans: vi kodar **inte** `employees`/`revenue`-regler mot DKK/NOK-gränser
i v1. Geografiregeln räcker för att gömma posten för fel land. Behörighet i
siffror = `watchFor` + `needs-review` tills valutafält finns.

---

## 5. Källbladsmal (en fil per land, nästa steg)

Skapas i `docs/design/d11-sources-<land>.md` **före** någon JSON-post. Kolumner:

| id-förslag | provider | primär-URL | hämtad | typ | geography | vad källan säger (citat) | luckor | kodas? |
|---|---|---|---|---|---|---|---|---|
| `dk-innobooster-2026` | Innovationsfonden | … | 2026-09-.. | national | `["DK"]` | *(citat, inte parafras av konsult)* | t.ex. «pulje 3 budget saknas på sidan» | nej / ja efter HD |

En rad per *instrument*, inte per omgång, om omgångarna delar villkor
(`applicationWindow.note` listar cut-offs — samma mönster som EIC i T-007).

Godkänd kodning = Human ✔ på raden **och** inga öppna luckor som rör hard-regler.

---

## 6. Arbetsordning efter detta upplägg

| WP | Vad | Blockerad av | Resultat |
|---|---|---|---|
| **WP0** | Detta dokument | — | T-020 utredning — **klar 2026-09-06** |
| **WP1** | Källblad DK (`d11-sources-dk.md`) | — | **klar 2026-09-06** — Innobooster 4. pulje primär; SMV:Digital lucka |
| WP2 | Källblad NO | — | Innovasjon Norge + Forskningsrådet + SkatteFUNN. NORSIS förblir stängd |
| WP3 | Källblad FI | — | Business Finland call-sida (inte nyheten) + elinvoimakeskus |
| WP4 | HD-012 besvarad | Human | Q1–Q6 |
| WP5 | Schema om HD kräver (currency-enum, test 14→≥14) | WP4 | egen PR, inga poster |
| WP6 | Första poster i `dk\|no\|fi-2026.json` | WP1–WP5 + per-rad ✔ | ≤ 3 per land, `checkedOn` = hämtningsdag |

WP1–WP3 får köras parallellt (olika filer). WP6 aldrig parallellt med WP5
(samma validator/testyta — analogt BL-009).

«Kör nästa» efter merge av denna PR = **WP1 källblad DK**, inte JSON.

---

## 7. Påverkan på befintlig SE-katalog och PR #4

- `data/grants/2026.json` rörs **inte** i D11 förrän ev. `watchFor`-not om
  nationell Eurostars-medfinansiering (egen HD-rad).
- T-019 ([PR #4](https://github.com/GuyverX2/salesos-grants/pull/4), region-`eq`)
  ägs av annan session. D11 rör inte `src/engine/match.ts`. Om T-019 landar
  kan VGR-regionregler bli maskinella; nordiska regioner (fylke, ELY-område)
  väntar tills samma op finns — tills dess text i `watchFor` (D-12-mönstret).
- T-016 förblir språkspår, inte landspår.

---

## 8. Definition of done för *denna* leverans (WP0)

- [x] Utredningsupplägg committed under `docs/design/`.
- [x] NORSIS dokumenterad som icke-källa; NO-portaler utpekade.
- [x] DK- och FI-kandidatportaler utpekade utan kodade villkor.
- [x] Schema-luckor lyfta som HD-012, inte tyst «fixade».
- [x] Inga nya rader i `data/grants/`.
- [x] Inga påhittade belopp/datum i katalogform.

Nästa Human-order efter merge: «kör nästa» → WP1.
