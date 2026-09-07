# D11 HD-012 beslutsunderlag — efter WP0–WP3

> **SUPERSEDED IN PART / HISTORICAL DECISION INPUT.** Human valde senare full-model-spåret i
> `HUMAN-DECISIONS.md` HD-012: inga note-only-, `watchFor`- eller Stockholm/FI-genvägar.
> Canonical implementation task är T-029 i `TASKS.md`; följ inte rekommendationerna i §2–§3
> där de avviker från det registrerade utfallet.

_Hämtat och sammanställt 2026-09-07 av Arena session `01a078e3`._

Detta dokument sammanfattar vad som nu faktiskt behöver avgöras i **HD-012** efter att
följande utredningssteg är klara:

- **WP0** `docs/design/d11-nordic-catalog-investigation.v1.md`
- **WP1** `docs/design/d11-sources-dk.md`
- **WP2** `docs/design/d11-sources-no.md`
- **WP3** `docs/design/d11-sources-fi.md`

**Ingen** rad i `data/grants/` ändras av detta beslutsunderlag.
Detta dokument ger bara Human ett kort, repo-förankrat val inför nästa steg.

---

## 1. Vad som redan är klart

### Klara kandidatspår från primärkällor

| Land | Starkaste förstakandidat | Möjlig nästa kandidat | Medvetet ej först |
|---|---|---|---|
| DK | `dk-innobooster-2026` | ev. Eurostars-medfinansieringsnot på befintlig EU-post | SMV:Digital (lucka), Innofounder (stängd / CMS-fel), EIFO (lån) |
| NO | `no-innovasjonskontrakter-2026` | `no-skattefunn-2026` | `no-ipn-industri-og-tjenester-2026` (bred, svårare att maskinkoda) |
| FI | `fi-sprint-grant-2026` | regional `fi-yrityksen-kehittamisavustus-vs-2026` senare | Tempo (stängd), NIY/DTA (ingen verifierad öppen call i denna WP) |

### Klara begränsningar i nuvarande kod/schema

| Område | Nuvarande läge | Konsekvens |
|---|---|---|
| Filnamn | `data/grants/2026.json` används redan för SE + delade EU-program | vi bör inte byta i smyg utan Human-beslut |
| Valuta | `amount.currency` accepterar bara `SEK | EUR` | DKK/NOK kan inte kodas som strukturerade belopp idag |
| Profilfält | pengar/trösklar i `CompanyProfile` är SEK-orienterade | DKK/NOK-trösklar kan inte prövas maskinellt utan ny modell |
| Deadline-motor | datum tolkas i `Europe/Stockholm` | Finland kan få ±1 dags skillnad om vi försöker vara för exakta på sluttid |
| Testlåsning | katalogtest har tidigare låst exakt antal poster | första landfilen får inte bygga på ett gammalt exakt antal-antagande |

---

## 2. Rekommenderat HD-012-utfall

### Q1 — SE-filnamn

**Rekommendation:** behåll `data/grants/2026.json` och lägg till:

- `data/grants/dk-2026.json`
- `data/grants/no-2026.json`
- `data/grants/fi-2026.json`

**Varför:**
- minsta möjliga förändring
- inget osynligt breaking change för kod/exempel som redan pekar på `2026.json`
- räcker för att börja koda nationella poster separat

### Q2 — DKK/NOK i `amount`

**Rekommendation:** skriv lokala belopp i `amount.note` tills vidare; gör **ingen** agent-omräkning till EUR.

**Varför:**
- schema saknar `DKK`/`NOK`
- FX-omräkning vore påhittad data i katalogen
- note-fältet låter oss bevara officiella belopp utan falsk precision

**Följd:** om Human senare vill ha strukturerade DKK/NOK-belopp behövs en separat schema-PR (WP5).

### Q3 — DKK/NOK-trösklar mot SEK-profiler

**Rekommendation:** skriv dessa som kundsynliga `watchFor`-texter i v1; lägg inte påhittade `lte`/`gte` mot SEK-fält.

**Varför:**
- profilmodellen saknar säkert sätt att uttrycka lokala valuta- och balanskrav
- bättre att visa "kräver manuell kontroll" än att ge fel pass/fail

### Q4 — Finland-tidszon

**Rekommendation:** behåll `Europe/Stockholm` i motorn och dokumentera ev. finsk tidszonsavvikelse i `applicationWindow.note`.

**Varför:**
- ingen ny motorändring krävs för att börja med Finland
- minskar scope i WP5
- call-sidorna som hittats i WP3 är antingen löpande eller kan beskrivas utan minutprecision i v1

### Q5 — EU-dedup

**Rekommendation:** ja — delade EU-program stannar i `2026.json`; landfiler ska bara bära **nationella / regionala / tax**-spår.

**Varför:**
- undviker dubbletter av Eurostars / EIC / Horisont / DIGITAL
- matchningen förblir begriplig för kunden
- nationella medfinansieringsnoter kan i stället läggas på befintliga EU-poster eller som egna nationella rader när det verkligen är separata instrument

### Q6 — Första batch efter HD-012

**Rekommendation:** max tre flaggskepp per land, med denna startlista:

| Land | Rekommenderad första kodningspost | Nästa kandidater |
|---|---|---|
| DK | `dk-innobooster-2026` | ev. senare nationell rad / ingen SMV:Digital förrän primärsida finns |
| NO | `no-innovasjonskontrakter-2026` | `no-skattefunn-2026`, ev. senare `no-ipn-industri-og-tjenester-2026` |
| FI | `fi-sprint-grant-2026` | regional `fi-yrityksen-kehittamisavustus-vs-2026` först när regionspråk/avgränsning är beslutad |

**Varför:**
- dessa tre spår har tydligast primärkällor i nuvarande utredning
- de minimerar behovet av ny regel-DSL före första leverans
- de undviker de mest tveksamma/övertunga regionala och forskningsadministrativa spåren i v1

---

## 3. Vad som händer efter beslutet

### Om Human godkänner rekommendationen rakt av

Nästa steg i ordning blir:

1. **WP5 (liten schema-/testjustering endast om nödvändigt)**
   - säkra att exakta grant-count-lås inte blockerar nya filer/poster
   - **ingen** DKK/NOK-schemaändring om vi kör note-only för lokala belopp
2. **WP6 (första kodade poster)**
   - börja med `dk-innobooster-2026`
   - därefter `no-innovasjonskontrakter-2026` och/eller `no-skattefunn-2026`
   - därefter `fi-sprint-grant-2026`

### Om Human i stället vill ha strukturerad DKK/NOK-stöd först

Då blir ordningen:

1. schema-PR för `amount.currency += DKK | NOK`
2. test-/docsjusteringar
3. först därefter första kodade nordiska poster

Detta är fullt möjligt men större scope än note-only-spåret.

---

## 4. Det här bör fortfarande **inte** göras utan nytt beslut

- inte döpa om `2026.json` i smyg
- inte agent-omräkna DKK/NOK till EUR
- inte maskinkoda valuta- eller balanskrav mot SEK-profiler utan uttryckligt beslut
- inte duplicera EU-program i landfiler
- inte koda Tempo som finsk startuppost
- inte koda NORSIS som norsk källa

---

## 5. Kort Human-svar som räcker

Följande räcker för att låsa HD-012:

> Q1 behåll `2026.json`; Q2 note-only; Q3 `watchFor`; Q4 Stockholm+FI-note; Q5 ja, ingen EU-dedup; Q6 börja med DK Innobooster, NO Innovasjonskontrakter + SkatteFUNN, FI Sprint.

Om Human vill avvika räcker det att skriva bara den del som avviker.
