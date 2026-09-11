# T-029 (ursprungligen T-021) — nordiska modellförkrav före första kodade D11-poster

> **Status:** DONE
> Implemented and merged in PR #8 (2026-09-07). Retained for context; follow `TASKS.md` T-029.

> **CURRENT INTENT, REMAPPED ID.** Filnamnet bevaras som historisk referens, men PR #4:s
> task-register använder T-021 för septemberexpansionen. Canonical task-id för detta arbete är
> därför **T-029** i `TASKS.md`.

_Status: implementerat kontrakt för T-029 på sessionens feature branch. Inga
`data/grants/`-poster ändrades; dokumentet bevarar både beslut och valda fältnamn._

Bakgrund:
- **HD-012** har efter WP0–WP3 låsts till att nordisk kodning ska **vänta på full modell** i stället för att använda `amount.note` + `watchFor` som v1-spår.
- Därmed behövs en explicit uppgift före första `dk|no|fi-2026.json`-posterna.

Mål:
- möjliggöra kodning av DK/NO/FI-poster utan påhittad FX-konvertering
- behålla bakåtkompatibilitet för nuvarande SE/EU-profiler och API/CLI-anrop
- fail-closed: valutamismatch eller saknad lokal ekonomidata ska ge `unknown`, inte falsk `pass`/`fail`

---

## 1. Problem som måste lösas

| Problem | Var det syns | Varför T-020 inte ska kringgå det |
|---|---|---|
| `amount.currency` saknar `DKK`/`NOK` | DK/NO-belopp kan inte uttryckas strukturerat | note-only avvisades i HD-012 |
| Profilen är SEK-orienterad | lokala omsättnings-/budget-/de minimis-trösklar kan inte prövas säkert | falsk SEK-jämförelse vore påhittad fakta |
| Deadline-motorn antar Stockholm | FI-fönster kan få fel dag nära cutoff | Human valde full modell, inte textkompensation |
| Katalogtest låser åter ett exakt totalantal (`16` efter T-021-expansionen) | första nya landpost river tester av fel skäl | behöver göras robust innan kodning |

---

## 2. Rekommenderad modellriktning

### 2.1 Pengar i grant-katalogen

- utöka `amount.currency` till att även tillåta `DKK` och `NOK`
- **ingen** automatisk valutakonvertering i agent eller runtime
- existerande `SEK`/`EUR`-poster förblir orörda

### 2.2 Pengar i företagsprofilen

Rekommenderad princip: **additiv, bakåtkompatibel lokalvalutamodell**.

Det betyder:
- nuvarande SEK-fält lämnas kvar oförändrade
- nya frivilliga lokalvalutafält läggs till för nordisk användning
- motorn får bara jämföra värden när rätt valuta uttrycks explicit; annars `unknown`

T-029 fastställde följande additiva fältnamn:
- `CompanyProfile.localFinancials.currency`
- `localFinancials.revenue|balanceTotal|stateAidLast3Years`
- `localFinancials.budget.total|requested|ownContribution`

De äldre top-level-beloppen och `budget.*SEK` förblir SEK. Ett lokalt block kan även
vara SEK och prioriteras då per angivet värde med legacy-fallback.

### 2.3 Monetary rules

Implementerat kontrakt:
- `EligibilityRule.currency?: Currency` på numeriska monetära regler
- monetära fält är `revenue`, `balanceTotal`, `stateAidLast3Years`,
  `derived.revenueOrBalance` samt `budget.total|requested|ownContribution`
- om grant-regeln säger DKK/NOK/EUR men profilen bara har SEK-uppgifter, blir utfallet `unknown`
- utelämnad valuta betyder legacy-SEK; ingen dold konvertering

### 2.4 Per-grant tidszon för windows

Implementerat kontrakt:
- `applicationWindow.timeZone` är en **valfri, validator-kontrollerad IANA-zon**
- default för befintliga poster förblir `Europe/Stockholm`
- FI-poster kan använda `Europe/Helsinki` där källan kräver det
- DK/NO kan vid behov uttryckas explicit som `Europe/Copenhagen` / `Europe/Oslo`

### 2.5 Tester

- exakta katalogantal får inte vara ett globalt kontrakt för alltid
- tester ska i stället låsa:
  - unika id:n
  - validatorn accepterar de nya valutorna
  - gamla poster laddas fortsatt grönt
  - nya landfiler kan läggas till utan att en hårdkodad totalsiffra måste bytas överallt

---

## 3. Vad T-029 bör leverera

1. typ-/validatorstöd för `DKK` och `NOK`
2. additive profilfält för lokalvalutaekonomi, utan att ta bort dagens SEK-fält
3. explicit valutastöd i pengarelaterade regler eller motsvarande fail-closed mekanism
4. valfri tidszon på `applicationWindow`
5. testomläggning bort från exakt global grant-count som blockerar nya landposter
6. docs-uppdateringar i `README.md`, `docs/DATA-MODEL.md`, `docs/ARCHITECTURE.md`

---

## 4. Medvetna skyddsräcken

- ingen FX-konvertering
- inga tysta ändringar av nuvarande API/CLI-beteende
- inga omskrivningar av existerande SE-poster utan källskäl
- inga nordiska JSON-poster innan T-029 är klar och reviewad

---

## 5. Föreslagen ordning efter beslutet

1. **T-029** — modellförkrav
2. verifiering / docs
3. därefter **T-024** med den shortlist som redan finns i HD-012:
   - DK Innobooster
   - NO Innovasjonskontrakter
   - NO SkatteFUNN
   - FI Sprint

Det regionala finska `yrityksen kehittämisavustus`-spåret bör fortfarande vänta tills regionspråket är stabilt även efter T-029.
