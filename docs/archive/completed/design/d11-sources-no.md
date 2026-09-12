# D11 källblad — Norge

> **Status:** HISTORICAL (source evidence snapshot, fetched 2026-09-07) — evidence for the encoded NO rows; not a runtime source.
> **Reviewed:** 2026-09-11

_Hämtad **2026-09-07**. Inga poster i `data/`. Citat är från primärsidor.
Belopp, procentsatser och datum här är **källanteckningar**, inte katalogfakta —
kodning kräver HD-012 + Human ✔ på raden (samma protokoll som HD-005)._

Ägare: Arena-session `01a078e3` (T-020 WP2). Plan: `d11-nordic-catalog-investigation.v1.md`.

**Index (inte primärregel):** [Altinn — Støtteordninger](https://info.altinn.no/starte-og-drive/stotteordninger/) är en officiell översikt över norska stödordningar. Används bara för att *hitta* rätt primär-URL.

**Sekundärkällor som inte får bli `sources[]`:** igaidi.no, tilskudd.ai, vitandi.no, shifter.no, konsultbloggar och nyhetsbrev om SkatteFUNN / Innovasjon Norge.

---

## Sammanfattning

| id-förslag | provider | primär-URL | hämtad | typ | geography | kodas? |
|---|---|---|---|---|---|---|
| `no-innovasjonskontrakter-2026` | Innovasjon Norge | [Tilskudd til innovasjonskontrakter](https://www.innovasjonnorge.no/tjeneste/tilskudd-til-innovasjonskontrakter) | 2026-09-07 | national | `["NO"]` | **ja efter HD-012 + rad-✔**. Stark NO-kandidat i första batch |
| `no-skattefunn-2026` | Forskningsrådet / Skatteetaten (SkatteFUNN) | [SkatteFUNN 2026-utlysning](https://www.forskningsradet.no/utlysninger/2026/skattefunn-skattefradrag-for-forskning-og-utvikling-i-et-nyskapende-naringsliv/) + [vem kan söka](https://www.forskningsradet.no/skattefunn/hvem/) | 2026-09-07 | tax | `["NO"]` | **ja efter HD-012 + rad-✔**. Första norska skatteposten |
| `no-ipn-industri-og-tjenester-2026` | Forskningsrådet | [Innovasjonsprosjekt i næringslivet: Industri og tjenestenæringer 2026](https://www.forskningsradet.no/utlysninger/2026/innovasjonsprosjekt-naringslivet-industri-og-tjenestenaringer/) | 2026-09-07 | national | `["NO"]` | **inte första batch som default**. Bra tredje NO-kandidat om Human vill ha en FoU-utlysning utöver SkatteFUNN |
| Altinn-støtteordninger | Digdir / Altinn | [Støtteordninger](https://info.altinn.no/starte-og-drive/stotteordninger/) | 2026-09-07 | — | — | **nej** — index, inte bidragsregel |
| NORSIS / NorSIS | — | ingen relevant primär utlysningssida | 2026-09-07 | — | — | **nej** — icke-givare / icke-källa |
| Enova m.fl. nisch | diverse | energispecifika utlysningar | 2026-09-07 | — | — | nej i första batch (sektor-/energinisch) |

---

## 1. `no-innovasjonskontrakter-2026` — konkret Innovasjon Norge-kandidat

### Primärkälla (2026-09-07)

| Roll | URL | Sidans status vid hämtning |
|---|---|---|
| Aktuell tjänstesida | https://www.innovasjonnorge.no/tjeneste/tilskudd-til-innovasjonskontrakter | `Type tjeneste: Tilskudd` · `Målgruppe: Små og mellomstore bedrifter med innovasjonsprosjekt` · `Søknadsfrist: Løpende` · `Hvor mye: Minimum 1 million kroner` |

### Vad källan säger (citat, inte parafras av konsult)

Från tjänstesidan, hämtad 2026-09-07:

> Ordningen gir tilskudd til leverandørbedrifter som utvikler nye produkter eller løsninger i forpliktende samarbeid med en eller flere pilotkunder.

> Pilotkundene kan være offentlige eller private virksomheter, og innovasjonsprosjektet skal ha betydelig kommersielt potensial.

> Målgruppe: Små og mellomstore bedrifter med innovasjonsprosjekt.

> Søknadsfrist: Løpende.

> Hvor mye: Minimum 1 million kroner.

Om kombination med annan offentlig finansiering:

> Det skal opplyses i søknaden hvorvidt det er søkt eller vil bli søkt annen offentlig støtte til prosjektet.

> Ved fastsettelse av tilskuddsbeløpet legger derfor vi til grunn at det ikke mottas annen offentlig støtte, herunder Skattefunn, enn det som er oppgitt i søknaden.

### Föreslagen kodning *efter* HD-012 + rad-✔ (inte utförd)

| Fält | Förslag | Varför det väntar |
|---|---|---|
| `id` | `no-innovasjonskontrakter-2026` | — |
| `geography` | `["NO"]` | Implicit geo-regel döljer posten för SE/DK/FI-kunder |
| `type` | `national` | — |
| `url` | tjänstesidan ovan | Stabil primärsida |
| `applicationWindow` | ingen fast datumruta; behandla som löpande och förklara i `summary` / `watchFor` | Nuvarande datumfält passar dåligt för löpande ordningar utan stängningsdatum |
| `amount` | minimum 1 000 000 NOK i `amount.note`; inget max talat på sidan | **HD-012 Q2/Q3:** NOK stöds inte i enum / profilfält prövar inte NOK-regler |
| `eligibility` | målgrupp = SME + pilotkundssamarbete, men som text i `watchFor` tills Human godkänt ev. förenklad maskinkodning | «SMB» + «pilotkund» är inte fullt översättbart till dagens regel-DSL utan risk för falsk precision |
| `sources[]` | tjänstesidan (+ ev. legal-basis-sida senare om kodning kräver) | `checkedOn: 2026-09-07` |
| `phase` | 1 | Sidan är löpande / aktiv vid hämtning |

### Luckor innan ✔

1. Sidan anger **minimum** 1 miljon NOK men ingen tydlig övre gräns på själva tjänstesidan.
2. Kravet på «forpliktende samarbeid» med pilotkund är centralt men blir lätt fel om det översätts till ett för enkelt ja/nej-fält.
3. «Små og mellomstore bedrifter» antyder SME-definition, men sidan citerar inte här den fulla rättsliga definitionen — kodning som exakt `employees <= 249` kräver Human-godkänd tolkning eller en tydligare primärregel.
4. Finansieringsnivå / stödandel publiceras inte här som ett enkelt fast tal; statstödsbedömningen verkar ske per case.

**Rekommendation:** en av två norska flaggskeppsposter i första WP6-batchen, tillsammans med SkatteFUNN.

---

## 2. `no-ipn-industri-og-tjenester-2026` — Forskningsrådets breda FoU-utlysning

### Primärkälla (2026-09-07)

| Roll | URL | Sidans status vid hämtning |
|---|---|---|
| Aktiv utlysning | https://www.forskningsradet.no/utlysninger/2026/innovasjonsprosjekt-naringslivet-industri-og-tjenestenaringer/ | `Søknadsfrist: Løpende` · `Status: Aktiv` · `Støttegrenser: Kr 1 000 000-16 000 000` · `Prosjektvarighet: 12-48 måneder` |

### Vad källan säger (citat, inte parafras av konsult)

Från utlysningen, hämtad 2026-09-07:

> Denne utlysningen er rettet mot bedrifter og har som mål å støtte innovasjonsprosjekter som inneholder betydelig innslag av industriell forskning (IF) og/eller eksperimentell utvikling (EU).

> Søknadsfrist: Løpende.

> Status: Aktiv.

> Støttegrenser: Kr 1 000 000-16 000 000.

> Vi krever at prosjektansvarlig gjennomfører prosjektet sammen med minst én samarbeidspartner (norsk bedrift) eller kjøper inn oppdragsforskning fra minst én FoU-leverandør.

> Prosjektansvarlig må være registrert i det norske foretaksregisteret og ha økonomisk aktivitet i Norge.

> Enkeltpersonforetak kan ikke være prosjektansvarlige, men de kan være samarbeidspartnere.

> Dere kan søke om støtte til å dekke inntil 50 prosent av kostnadene til hver enkelt av bedriftene i prosjektet.

> Utlysningen finnes både på norsk og engelsk. Den norske utlysningsteksten er juridisk bindende.

### Föreslagen kodning *efter* HD-012 + rad-✔ (inte utförd)

| Fält | Förslag | Varför det väntar |
|---|---|---|
| `id` | `no-ipn-industri-og-tjenester-2026` | — |
| `geography` | `["NO"]` | Implicit geo-regel döljer posten för andra länder |
| `type` | `national` | — |
| `url` | utlysningssidan ovan | Den norska texten är juridiskt bindande |
| `applicationWindow` | ingen fast stängningsdag; löpande | Modellen för `daysToClose` blir annars missvisande |
| `amount` | 1 000 000–16 000 000 NOK i `amount.note` | **HD-012 Q2:** NOK stöds inte i enum |
| `fundingRate` | inte ett enda tal — beror på företagsstorlek och IF/EU-aktiviteter; skriv som text i `watchFor` | Skulle bli falskt exakt om vi kodar ett enda procenttal |
| `eligibility` | `watchFor` för norsk registrering, ekonomisk aktivitet i Norge, samarbetspartner/FoU-leverantör och statsstödsvillkor | Dagens DSL uttrycker inte den viktiga alternativen «partner eller FoU-leverantör» på ett säkert sätt |
| `sources[]` | utlysningssidan | `checkedOn: 2026-09-07` |
| `phase` | 1 | Aktiv och löpande vid hämtning |

### Luckor innan ✔

1. Utlysningen är bred och process-tung; den passar sämre som första enkla katalogpost än SkatteFUNN.
2. Kravet «minst én samarbeidspartner … eller … minst én FoU-leverandør» kan inte kodas rakt av med nuvarande regeluppsättning utan att förlora den alternativa vägen.
3. Registrering i norska foretaksregistret + ekonomisk aktivitet i Norge är starkare än bara `country: "NO"` i kundprofilen.
4. Stödprocenten varierar med företagsstorlek och om kostnaderna är industriell forskning eller experimentell utveckling.

**Rekommendation:** bra tredje NO-rad om Human vill ha en bred FoU-utlysning, men inte default i första tvåposters-batchen för Norge.

---

## 3. `no-skattefunn-2026` — norsk FoU-skattereduktion

### Primärkällor (2026-09-07)

| Roll | URL | Sidans status vid hämtning |
|---|---|---|
| 2026-utlysning | https://www.forskningsradet.no/utlysninger/2026/skattefunn-skattefradrag-for-forskning-og-utvikling-i-et-nyskapende-naringsliv/ | `Søknadsfrist: Løpende` · `Status: Aktiv` · `Prosjektvarighet: 1-48 måneder` · `Garantifrist: 1. sep. 2026` |
| Behörighet | https://www.forskningsradet.no/skattefunn/hvem/ | förklarar organisasjonsnummer, skatteplikt, FoU-krav och kombination med annan stöd |
| Ansökningsguide | https://www.forskningsradet.no/skattefunn/sok/ | förklarar 1 september-garantin och att sen ansökan kan missa innevarande år |

### Vad källan säger (citat, inte parafras av konsult)

Från 2026-utlysningen, hämtad 2026-09-07:

> SkatteFUNN er en rettighetsbasert skattefradragsordning for norske bedrifter. Du kan få skattefradrag for 19 prosent av kostnadene til et forsknings- og utviklingsprosjekt.

> Søknadsfrist: Løpende.

> Status: Aktiv.

> Tidligste tillatte prosjektstart 1. jan. 2026.

> Garantifrist 1. sep. 2026. Søknader sendt innen denne datoen blir ferdigbehandlet i løpet av året og gir skattefradrag for det året.

> Norske bedrifter som har et organisasjonsnummer og som er skattepliktige til Norge kan søke.

> Du kan søke om skattefradrag på 19 % av kostnadene til FoU-aktivitetene i prosjektet. Prosjektet kan maksimalt ha kostnader på 25 millioner kroner pr. inntektsår og pr. bedrift.

Från sidan om vem som kan söka:

> Det er ikke krav til at bedriften må være i skatteposisjon.

> Det er mulig å kombinere SkatteFUNN med andre støtteordninger.

> Vi anbefaler å søke tilskudd fra andre støtteordninger først, og eventuelt SkatteFUNN senere.

Från ansökningsguiden:

> Alle søknader sendt inn senest denne datoen er garantert behandling innen utgangen av året og vi kan garantere at de kan få skattefradrag i inneværende år.

> De bedriftene som søker etter garantifristen, kan miste muligheten til å føre fradrag for kostnader i søknadsåret.

### Föreslagen kodning *efter* HD-012 + rad-✔ (inte utförd)

| Fält | Förslag | Varför det väntar |
|---|---|---|
| `id` | `no-skattefunn-2026` | — |
| `geography` | `["NO"]` | Implicit geo-regel döljer posten för fel land |
| `type` | `tax` | Ordningsformen är skattefradrag, inte bidrag |
| `url` | 2026-utlysningen | mest precis som kataloglänk |
| `applicationWindow` | möjlig kandidat: `opens: 2026-01-01`, `closes: 2026-12-31`, `recurring: true`, note om garantifrist 1 sep | Modellen måste tydligt skilja mellan «kan fortfarande söka» och «garanterad behandling samma år» |
| `fundingRate` | `0.19` | Procenten är uttrycklig och valutasäker |
| `amount` | kostnadstak 25 000 000 NOK i `amount.note` | **HD-012 Q2:** NOK stöds inte i enum |
| `eligibility` | geografi maskinellt; org.nr/skatteplikt/FoU-kvalificering i `watchFor` tills vidare | Profilen har inte egna fält för norsk skatteplikt eller FoU-definition |
| `sources[]` | utlysning + `hvem/` + `sok/` | `checkedOn: 2026-09-07` |
| `phase` | 1 | Aktiv och öppen vid hämtning |

### Luckor innan ✔

1. Garantisemantiken (1 september) är **inte samma sak** som sista möjliga dag att söka; kundtexten måste förklara båda korrekt.
2. «Skattepliktig til Norge» kan inte reduceras till enbart `country: "NO"` utan visst manuellt omdöme.
3. FoU-kravet är kvalitativt; dagens profilmodell har inget säkert sätt att automatiskt avgöra om projektet når SkatteFUNN:s FoU-definition.
4. Kostnadstaket är i NOK; ingen valutamodell ännu för norska belopp.

**Rekommendation:** första norska `tax`-posten i WP6-batchen.

---

## 4. Altinn-index och NORSIS — vad som *inte* är en katalogpost

### Altinn = officiellt index, inte primärregel

[Altinn — Støtteordninger](https://info.altinn.no/starte-og-drive/stotteordninger/) säger:

> Det offentlige tilbyr en rekke støtteordninger. Vi har samlet en oversikt over disse.

Det är värdefullt som upptäcktsyta, men inte som `sources[]` för en faktisk grant-rad.
Primärsidan måste fortfarande vara Innovasjon Norge / Forskningsrådet / SkatteFUNN.

### NORSIS / NorSIS förblir stängd som källa

WP0:s slutsats står fast: NorSIS är inte en SMF-finansiär och ska inte ge poster i `no-2026.json`.
Ingen relevant primär utlysningssida hittades här; Norge-spåret ska tas från Innovasjon Norge,
Forskningsrådet och SkatteFUNN i stället.

---

## 5. Medvetet utanför v1

| Instrument | Varför inte |
|---|---|
| Innovasjon Norge-lån / garantier | Lån/garanti snarare än bidrag eller skatt; risk för Almi-liknande glidning |
| Enova | Energi-/industrinisch; inte generell första NO-batch |
| Sektorspecifika IPN-utlysningar (sjømat, bioökonomi, FFL/JA) | Relevanta men smalare; börja med bredare nationella spår först |
| Altinn-rader | Index, inte primära regelkällor |
| NORSIS / NSM | Inte grant-givare för denna katalog |

---

## 6. WP2 DoD

- [x] Källblad committed. Inga rader i `data/grants/`.
- [x] Innovasjon Norge-kandidat vald från primär tjänstesida, inte sekundäröversikt.
- [x] Forskningsrådet IPN dokumenterad som aktiv bred utlysning, men inte överförenklad till fel maskinregel.
- [x] SkatteFUNN dokumenterad som `tax`-spår med 19 % + 1 september-garantifrist.
- [x] Altinn markerad som index; NORSIS kvar stängd som källa.
- [x] Alla tal ovan är citat med URL + datum — Human ✔ krävs före JSON.

Nästa «kör nästa» = **WP3 källblad Finland**.
