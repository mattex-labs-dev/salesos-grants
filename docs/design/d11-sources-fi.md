# D11 källblad — Finland

> **Status:** HISTORICAL (source evidence snapshot, fetched 2026-09-07) — evidence for the encoded FI row; not a runtime source.
> **Reviewed:** 2026-09-11

_Hämtad **2026-09-07**. Inga poster i `data/`. Citat är från primärsidor.
Belopp, procentsatser och datum här är **källanteckningar**, inte katalogfakta —
kodning kräver HD-012 + Human ✔ på raden (samma protokoll som HD-005)._

Ägare: Arena-session `01a078e3` (T-020 WP3). Plan: `d11-nordic-catalog-investigation.v1.md`.

**Index (inte primärregel):** Business Finlands nyhetssida från 2026-01-21 används bara för att fastslå att **Tempo inte öppnar igen** och att **Sprint** är den nya ingången. Själva kodningskandidaten hämtas från den öppna Sprint-callen.

**Sekundärkällor som inte får bli `sources[]`:** gamla Tempo-guider, startupbloggar, konsultsidor, nyhetsbrev och sammanfattningar av Business Finland / ELY / elinvoimakeskus.

---

## Sammanfattning

| id-förslag | provider | primär-URL | hämtad | typ | geography | kodas? |
|---|---|---|---|---|---|---|
| `fi-sprint-grant-2026` | Business Finland | [Sprint Grant from 1.9.2026](https://www.businessfinland.fi/en/services/funding/calls/2026/ongoing-sprint-grant-funding/) | 2026-09-07 | national | `["FI"]` | **ja efter HD-012 + rad-✔**. Första FI-flaggskeppet |
| `fi-yrityksen-kehittamisavustus-vs-2026` | Elinvoimakeskus / EAKR | [Yrityksen kehittämisavustus — Lounais-Suomi](https://elinvoimakeskus.fi/web/lounais-suomen-yrityspalvelut/yrityksen-kehittamisavustus) | 2026-09-07 | regional | `["FI"]` + regional gate TBD | **inte första batch som default**. Regionalt spår som kräver regionspråk/avgränsning |
| `fi-tempo` | Business Finland | [Funding services at the beginning of 2026](https://www.businessfinland.fi/en/whats-new/news/2026/what-do-business-finlands-funding-services-look-like-at-the-beginning-of-2026/) | 2026-09-07 | — | — | **nej** — tidigare call stängd, ska inte återkodas från gamla guider |
| Deep Tech Accelerator / NIY | Business Finland | nyhetssida 2026-01-21 | 2026-09-07 | — | — | nej nu — inte verifierad öppen call-sida i denna WP |

---

## 1. `fi-sprint-grant-2026` — Business Finlands nya förstaspår

### Primärkällor (2026-09-07)

| Roll | URL | Sidans status vid hämtning |
|---|---|---|
| Öppen call | https://www.businessfinland.fi/en/services/funding/calls/2026/ongoing-sprint-grant-funding/ | `Ongoing` · `September 1st 2026 -` |
| Bakgrund: Tempo stängd, Sprint ersätter | https://www.businessfinland.fi/en/whats-new/news/2026/what-do-business-finlands-funding-services-look-like-at-the-beginning-of-2026/ | nyhet som förklarar portföljskiftet, men **inte** primär kodningssida |
| Historik: pilotcall våren/sommaren 2026 | https://www.businessfinland.fi/en/services/funding/calls/2026/sprint-grant-funding-call/ | tidigare fast tidsfönster 2026-03-02–2026-08-31; ersatt av den löpande callen ovan |

### Vad källan säger (citat, inte parafras av konsult)

Från den öppna Sprint-callen, hämtad 2026-09-07:

> Continuous call from **September 1, 2026.** Business Finland processes applications and makes decisions continuously.

> The target group for this funding is small Finnish companies that are developing innovative solutions for international markets.

> **Companies under five years old:** Startups seeking rapid international growth that have not previously received Business Finland funding.

> **Companies five years old and over:** Companies seeking a significant change in direction in their business based on innovation and aiming for rapid international growth.

> The funding is a de minimis grant that does not need to be repaid by the beneficiary. Companies can apply for funding for a project with an estimated cost of 100,000–133,334 euros. The Funding Agency’s funding covers 75% of the project's eligible costs, meaning that a company can apply for funding of 75,000–100,000 euros.

> The funding must be used for a project in which at least two-thirds of the cost is research and development (R&D).

> A “small company” refers to a small enterprise as defined by the EU, which employs fewer than 50 people and has an annual turnover or balance sheet total not exceeding 10 million euros.

> The applicant must have sufficient cash resources to carry out the project and to pay other costs arising during the project period.

> The applicant must have an equity investment of at least EUR 50,000 in the balance sheet, paid to the company in cash.

> The applicant is a company registered in Åland that does not have a fixed establishment and operations in mainland Finland.

Från nyheten 2026-01-21:

> The previously closed Tempo funding call will not be reopened. Instead, during early 2026, Business Finland will launch the Sprint funding call for small companies that have a new innovation and the potential for rapid international growth.

### Föreslagen kodning *efter* HD-012 + rad-✔ (inte utförd)

| Fält | Förslag | Varför det väntar |
|---|---|---|
| `id` | `fi-sprint-grant-2026` | — |
| `geography` | `["FI"]` | Implicit geo-regel döljer posten för andra länder |
| `type` | `national` | — |
| `url` | den löpande Sprint-callen från 2026-09-01 | Aktuell primärsida vinner över äldre pilotcall |
| `applicationWindow` | behandla som löpande från 2026-09-01; kundtext bör tala om att callen är kontinuerlig | Nuvarande datumfält passar dåligt när ingen slutdag anges |
| `amount` | `min: 75000`, `max: 100000`, `currency: EUR`; projektkostnad 100 000–133 334 EUR i `amount.note` | EUR stöds redan; här finns inget HD-012-hinder på valutan |
| `fundingRate` | `0.75` | uttryckligt på sidan |
| `eligibility` | delvis maskinellt: små företag (`employees < 50`) kan vara en kandidat; övriga krav i `watchFor` | omsättning/balansomslutning 10 M€ + Finnish Business ID + 50 k€ equity + 2/3 R&D + tidigare BF-stöd kräver fler profilfält än vi har |
| `sources[]` | ongoing Sprint-call + ev. bakgrundsnyhet om Tempo stängd | `checkedOn: 2026-09-07` |
| `phase` | 1 | Callen är öppen nu |

### Luckor innan ✔

1. Vi har **inga** profilfält för Finnish Business ID, 50 k€ equity eller tidigare Business Finland-finansiering.
2. `employees < 50` kan maskinkodas, men småföretagsdefinitionen innehåller också omsättning/balansomslutning i EUR som inte matchar dagens SEK-profilspråk utan översättningsrisk.
3. Kravet att minst två tredjedelar av projektkostnaden ska vara R&D är projektupplägg, inte bara bolagsprofil.
4. Åland-undantaget kräver mer geografisk precision än bara `country: "FI"`.

**Rekommendation:** första finska flaggskeppsposten i WP6-batchen.

---

## 2. `fi-yrityksen-kehittamisavustus-vs-2026` — regionalt EAKR-/elinvoimakeskusspår

### Primärkälla (2026-09-07)

| Roll | URL | Sidans status vid hämtning |
|---|---|---|
| Regional infosida | https://elinvoimakeskus.fi/web/lounais-suomen-yrityspalvelut/yrityksen-kehittamisavustus | Satakunta + Varsinais-Suomi; flera 2026-hakujaksot; regionala linjer skiljer sig |

### Vad källan säger (citat, inte parafras av konsult)

Från sidan, hämtad 2026-09-07:

> Yrityksen kehittämisavustus on harkinnanvaraista valtionavustusta. Avustuksen ehdoissa ja painotuksissa on tiettyjä eroja maakuntien välillä.

> Satakunnassa ja Varsinais-Suomessa EAKR-ohjelmasta voidaan rahoittaa pk-yritysten kehittämis- ja investointihankkeita.

> **Satakunnan ja Varsinais-Suomen vuoden 2026 EAKR-hakujaksot:** 4.2.2026 - 31.3.2026; 2.4.2026 - 29.5.2026; 2.6.2026 - 31.8.2026; 2.9.2026 - 30.11.2026.

> Kohderyhmänä ovat erityisesti startup-yritykset sekä kansainvälistymistä suunnittelevat mikro- ja pienyritykset.

> Rahoitus kohdistetaan alle viisi vuotta toimineiden mikro- ja pienyritysten hankkeisiin. Tukitaso kehittämistoimenpiteissä voi olla enintään 50 % hyväksyttävistä kustannuksista. Hyväksyttävien kustannusten yläraja on enintään 100 000 euroa, jolloin avustus kehittämishankkeisiin voi olla enintään 50 000 euroa/hanke.

> Hakijan tulee olla yrityskooltaan pk-yritys, eli sillä on alle 250 työntekijää ja vuosiliikevaihto enintään 50 miljoonaa euroa tai taseen loppusumma 43 miljoonaa euroa.

> Yrityksellä tulee olla toimipaikka sen elinvoimakeskuksen alueella, jonka määrärahoista avustusta myönnetään.

> Tällä hetkellä Lounais-Suomen alueella ei ole avoinna kansallisia hakuja.

### Föreslagen kodning *efter* HD-012 + rad-✔ (inte utförd)

| Fält | Förslag | Varför det väntar |
|---|---|---|
| `id` | `fi-yrityksen-kehittamisavustus-vs-2026` | Regionen måste synas i id:t om vi inte låtsas att detta är hela Finland |
| `geography` | `["FI"]` + framtida regionregel | Land räcker inte; själva stödet är regionalt |
| `type` | `regional` | Mer korrekt än `national` |
| `url` | sidan ovan, eller ännu hellre specifik `hakuilmoitus` om Human vill koda en enskild omgång | Regionsidan samlar flera omgångar och undantag |
| `applicationWindow` | möjligt först när vi bestämmer om raden avser den allmänna EAKR-cykeln eller ett specifikt `hakujakso` | Flera 2026-fönster + undantag på samma sida |
| `amount` | max 50 000 EUR, 50 % rate för utvecklingsåtgärder i denna regionala linje | Beloppen är tydliga, men bundna till just denna regionala variant |
| `eligibility` | i första hand text i `watchFor`: pk-krav, <5 år i den här regionala linjen, verksamhetsställe i området, inga nationella FI-calls nu | Dagens modell saknar standardiserat FI-regionspråk och företagsställe-fält |
| `sources[]` | regional infosida (+ ev. specifik hakuilmoitus senare) | `checkedOn: 2026-09-07` |
| `phase` | 1 om vi väljer den öppna 2.9–30.11.2026-rundan; annars beroende på vald regional variant | För många varianter på en sida för att koda slentrianmässigt |

### Luckor innan ✔

1. Det här är **inte** en enhetlig nationell Finland-post; villkoren skiljer sig mellan regioner.
2. Vi saknar standard för hur finska regioner/områden ska uttryckas i `company.region` och i rules (`Varsinais-Suomi`, `Satakunta`, ev. elinvoimakeskus-område).
3. Sidan blandar allmänna EAKR-hakujaksot, särskilda regionala linjer och ReArm-spår.
4. Eftersom Lounais-Suomen sidan säger att inga nationella hakuja är öppna där nu, ska posten inte misstas för en bred nationell FI-satsning.

**Rekommendation:** dokumenterad som viktigt regionalt spår, men **inte** första finska batchen innan regionvokabulär och per-område avgränsning är bestämd.

---

## 3. Tempo / gamla guider — ska inte återuppväckas

Från Business Finlands nyhet 2026-01-21:

> The previously closed Tempo funding call will not be reopened.

Detta stänger den vanliga felvägen: gamla Tempo-sammanfattningar eller guider får inte bli nya katalogposter.
Om någon FI-startuppost ska kodas nu är det **Sprint**, inte Tempo.

---

## 4. Medvetet utanför v1

| Instrument | Varför inte |
|---|---|
| Tempo | uttryckligen stängd; ska inte kodas från äldre guider |
| NIY / Deep Tech Accelerator | nyheten säger bara att ev. nya calls kommer senare; ingen verifierad öppen call-sida använd i denna WP |
| Regionala specialspår som ReArm | för snävt / specialiserat för första batchen |
| Ålandsundantag som egen post | hör hemma som not/regel i relevant BF-post, inte som separat grant |

---

## 5. WP3 DoD

- [x] Källblad committed. Inga rader i `data/grants/`.
- [x] Business Finland Sprint dokumenterad från **öppen** primär call, inte bara från nyhet.
- [x] Tempo uttryckligen stängd och avgränsad bort.
- [x] Elinvoimakeskus / yrityksen kehittämisavustus dokumenterad som **regional** snarare än falskt nationell.
- [x] Regionspråk/regiongate flaggad som lucka före kodning.
- [x] Alla tal ovan är citat med URL + datum — Human ✔ krävs före JSON.

Nästa «kör nästa» = **WP4 / HD-012-beslut**, därefter ev. WP5 schema eller WP6 första kodade poster.
