# D11 källblad — andra nordiska batchen

> **Status:** DONE (source evidence snapshot)
> HD-015 was decided and the batch was encoded in T-036 (PR #11). Not a runtime source.

_Hämtad **2026-09-07**. Inga poster i `data/`. Citat är från primärsidor.
Belopp, procentsatser och datum här är **källanteckningar**, inte katalogfakta —
kodning kräver HD-015 + Human ✔ på raden (samma protokoll som HD-005/HD-012)._

Ägare: Arena-session `01a07d4b` (T-035). FORTSÄTTER D11-linjen från T-020 (WP0/WP1) och
T-023 (WP2/WP3); första batchen kodades i T-024/PR #9 och väntar på Human fakta-granskning.

**Index (inte primärregel):** [Virksomhedsguiden — Søg lån og tilskud](https://virksomhedsguiden.dk/content/temaer/skab-nye-produkter-og-services/ydelser/soeg-laan-og-tilskud-til-din-produktudvikling/97f42f75-90b8-4d2e-9bb0-591ba4ad54bb/)
och [Business Finland — Funding-sökning](https://www.businessfinland.fi/en/services/funding/)
används bara för att *hitta* kandidater.

**Sekundärkällor som aldrig får bli `sources[]`:** grantedai.com, peony.ink, konsultbloggar,
nyhetsbrev och sammanfattningar (gäller också DTA-uppgifter nedan).

---

## Sammanfattning

| id-förslag | provider | primär-URL | hämtad | typ | geography | bedömning |
|---|---|---|---|---|---|---|
| `no-ipn-industri-og-tjenester-2026` | Forskningsrådet | [IPN Industri og tjenestenæringer 2026](https://www.forskningsradet.no/utlysninger/2026/innovasjonsprosjekt-naringslivet-industri-og-tjenestenaringer/) | 2026-09-07 | national | `["NO"]` | **stark kandidat batch 2** (HD-015 Q1) |
| `fi-bf-rd-smf-2026` | Business Finland | [Research, development and piloting for SMEs and midcaps](https://www.businessfinland.fi/en/services/funding/funding-services/research-and-development-funding/research-and-development-funding/) | 2026-09-07 | national | `["FI"]` | **stark kandidat batch 2** (HD-015 Q1) |
| `fi-yrityksen-kehittamisavustus-*-2026` | Elinvoimakeskus / EAKR | [Yrityksen kehittämisavustus — Lounais-Suomi](https://elinvoimakeskus.fi/web/lounais-suomen-yrityspalvelut/yrityksen-kehittamisavustus) | 2026-09-07 | regional | `["FI"]` + regiongate | **förslag: vänta** — kräver regionvokabulär + spårbeslut (HD-015 Q2/Q3) |
| *(befintlig `eurostars`)* | EUREKA / IFD | [Preannouncement Eurostars Call 11](https://innovationsfonden.dk/en/p/international-collaborations/preannouncement-eurostars-3) | 2026-09-06 (WP1) | eu | redan `["EU"]` | **not-tillägg på befintlig rad** (HD-015 Q4), ingen ny rad |
| DK övrigt | diverse | virksomhedsguiden-indexet | 2026-09-07 | — | — | **fail-closed** — inga nya DK-rader nu (HD-015 Q5) |
| BF DTA / NIY | Business Finland | ingen verifierad öppen call-sida | 2026-09-07 | — | — | **watch** — primärkälla säger "senare" |

---

## 1. `no-ipn-industri-og-tjenester-2026` — Forskningsrådets breda FoU-utlysning

### Primärkälla (omhämtad 2026-09-07; sidan uppdaterad 22 apr 2026)

| Fält på sidan | Värde |
|---|---|
| Status / frist | `Status: Aktiv` · `Søknadsfrist: Løpende` |
| Støttegrenser | `Kr 1 000 000 - 16 000 000` |
| Prosjektvarighet | `12-48 måneder` |
| Projektstart | `Tidligste tillatte prosjektstart 15. apr. 2026` · `Seneste tillatte prosjektstart 15. apr. 2027` |
| Ram | `Antatt tilgjengelige midler Kr 678 000 000` |
| Sektorer | helsenæringen, IKT-næringen, prosess- och förädlingsindustrin, varuproducerande industri, bygg/anläggning/fastighet och tjänstenäringar |

Citat (2026-09-07):

> Denne utlysningen er rettet mot bedrifter og har som mål å støtte innovasjonsprojekter som
> inneholder betydelig innslag av industriell forskning (IF) og/eller eksperimentell utvikling (EU).

> Vi støtter prosjekter som har et omfang og en risikoprofil som tilsier at bedriftene ikke vil
> kunne gjennomføre prosjektet uten midler fra Forskningsrådet. … prosjektet og de aktuelle
> aktivitetene kan ikke ha startet opp før dere sender søknaden til oss.

> Utlysningen finnes både på norsk og engelsk. Den norske utlysningsteksten er juridisk bindende.

Från WP2-bladet (hämtat 2026-09-07, samma dag):

> Vi krever at prosjektansvarlig gjennomfører prosjektet sammen med minst én samarbeidspartner
> (norsk bedrift) eller kjøper inn oppdragsforskning fra minst én FoU-leverandør.

> Prosjektansvarlig må være registrert i det norske foretaksregisteret og ha økonomisk aktivitet
> i Norge. Enkeltpersonforetak kan ikke være prosjektansvarlige …

> Dere kan søke om støtte til å dekke inntil 50 prosent av kostnadene til hver enkelt av bedriftene
> i prosjektet.

### Föreslagen kodning efter HD-015 + rad-✔ (inte utförd)

| Fält | Förslag |
|---|---|
| `id` / `type` / `geography` | `no-ipn-industri-og-tjenester-2026` · `national` · `["NO"]` |
| `url` / `sources[]` | utlysningssidan (norska texten är juridiskt bindande); `checkedOn` = kodningsdagen |
| `amount` | `{ min: 1000000, max: 16000000, currency: "NOK" }` |
| `durationMonths` | `{ min: 12, max: 48 }` |
| `applicationWindow` | `{ opens: "2026-04-15", timeZone: "Europe/Oslo", note: löpande + tidigaste/senaste projektstart 15 apr 2026–15 apr 2027 }` — inget `closes` (löpande), samma mönster som `no-skattefunn-2026` |
| `fundingRate` | utelämna — andelen varierar med företagsstorlek och IF/EU-andel; text i `amount.note`/`watchFor` (»upp till 50 % per företag i projektet«) |
| `eligibility` | mjuk `partnersCountries` `exists`-regel med etikett om »partner (norskt bolag) ELLER FoU-leverantör via uppdragsforskning« — OR-vägen kan inte maskinkodas utan falsk precision |
| `fitTags` | sektorerna ovan + `fou`, `innovation`, `produktutveckling`, `industri` |

### Luckor innan ✔

1. OR-kravet (partner **eller** FoU-leverandør) kan inte uttryckas i regel-DSL:n utan att tappa
   alternativvägen — mjuk exists-regel + full text är kompromissen.
2. Stödprocentmatrisen (företagsstorlek × IF/EU) publiceras inte som ett tal — ingen
   `fundingRate` får hittas på.
3. Registrering i Foretaksregisteret + ekonomisk aktivitet i Norge är starkare än `country: "NO"`
   i kundprofilen → `watchFor`.
4. Insentiveffekt (projektet får inte ha startat) → `watchFor`.

---

## 2. `fi-bf-rd-smf-2026` — Business Finland FoU-finansiering för SMF/midcap (NY kandidat)

WP3 valde Sprint som första FI-flaggskepp; denna kontinuerliga huvudtjänst för större FoU-projekt
var utanför WP3:s fokus men är den naturliga andra FI-raden.

### Primärkälla (hämtad 2026-09-07; sidan uppdaterad 20 nov 2024)

> With the help of Business Finland's R&D funding, a company aiming for the international market
> can renew or develop completely new products, services, production methods or business models.

> Continuous call.

> Your company is an SME (less than 250 employees, a turnover of up to EUR 50 million or a balance
> sheet total of no more than EUR 43 million) or a midcap company (group-level turnover of up to
> EUR 300 million) that genuinely aims for significant international growth.

> We grant 50% grants for research projects in SMEs. When the content of the project is entirely
> industrial research, we grant a grant of 60% of the total eligible costs of the project. For
> midcap companies, the grant is 40% for research projects … 50% of the total eligible costs.

> The loan is intended for your company's development and piloting projects. As a rule, it can
> cover a maximum of 50% of the total cost of your project. … the loan may be partially waived.

> the granting of funding also requires that without it, the project could either not be
> implemented at all, or it could be implemented significantly slower or on a smaller scale.

### Föreslagen kodning efter HD-015 + rad-✔ (inte utförd)

| Fält | Förslag |
|---|---|
| `id` / `type` / `geography` | `fi-bf-rd-smf-2026` · `national` · `["FI"]` |
| `url` / `sources[]` | tjänstesidan ovan; `checkedOn` = kodningsdagen |
| `amount` | utelämna — ingen beloppsram anges på sidan (bidrag ELLER lån; andelar i text) |
| `fundingRate` | utelämna — 50/60 % (SMF) resp. 40/50 % (midcap) beroende på innehåll; text i `summary`/`watchFor` |
| `applicationWindow` | utelämna helt — kontinuerlig utan datum → motorn svarar »Löpande ansökningar« (samma mönster som `no-innovasjonskontrakter-2026`) |
| `eligibility` | mjuk EUR-regel `derived.revenueOrBalance lte 300000000, currency: EUR` med etikett »SMF (≤ 50 M€ omsättning eller ≤ 43 M€ balans) eller midcap (koncernomsättning ≤ 300 M€)«; INGEN hård anställdaregel — midcap får ha ≥ 250 anställda |
| `watchFor` | bidrag för forskning / lån för utveckling+pilotering; insentivkrav; My Business Finland + rådgivarmöte före ansökan; lånevillkor i text |

### Luckor innan ✔

1. Instrumentet blandar bidrag och lån — raden måste tydligt säga att lånedelen inte är ett bidrag
   (samma avgränsning som Almi/EIFO i WP1).
2. Finansieringsandelarna är en matris, inte ett tal — ingen `fundingRate` får hittas på.
3. Sidan är senast uppdaterad 2024-11-20; vid kodning ska aktuella riktlinjer/dokument länkas
   och `checkedOn` spegla en färre hämtning.

---

## 3. FI regionalt spår — förslag: vänta med kodning (HD-015 Q2/Q3)

### Omhämtad 2026-09-07 — läget har **förgrenats** sedan WP3

Lounais-Suomi-sidan (Satakunta + Varsinais-Suomi; rådgivare = **Keski-Suomen elinvoimakeskus**;
[Länsi-Suomen yritysrahoitusstrategia 2026](https://elinvoimakeskus.fi/documents/d/elinvoimakeskus/lansi-suomen-yritysrahoitusstrategia-2026_saavutettava-pakettu) gäller från 16.2.2026):

> **Satakunnan ja Varsinais-Suomen vuoden 2026 EAKR-hakujaksot:**
> 4.2.2026 - 31.3.2026; 2.4.2026 - 29.5.2026; 2.6.2026 - 31.8.2026; 2.9.2026 - 30.11.2026.

> **Vakka-Suomen erillishaku** … on käynnissä 2.4. - 30.9.2026 (Kustavi, Laitila, Pyhäranta,
> Taivassalo, Uusikaupunki ja Vehmaa) … äkillisen rakennemuutostilanteen myötä … päätöksiä
> tehdään jatkuvasti.

> **ReArm-haku** … avoinna 15.4. – 31.10.2026 … puolustusteollisuutta ja kaksikäyttötuotteiden
> valmistusta tukevan kapasiteetin vahvistamiseen … n. 4,1 miljoonaa euroa.

> Tällä hetkellä Lounais-Suomen alueella ei ole avoinna kansallisia hakuja.

Plus WP3-fakta: mikro/små företag < 5 år i målgrupp för utvecklingsspåret; ≤ 50 % för
utvecklingsåtgärder; godtagbara kostnader ≤ 100 000 € → bidrag ≤ 50 000 €/hanko; SMF < 250/50 M€/43 M€.

### Varför inte koda nu

1. Tre parallella spår (EAKR-hakujaksot, Vakka-Suomi-erillishaku, ReArm) med olika fönster,
   målgrupper och beslutsprocesser — en enda rad blir missvisande.
2. Villkoren skiljer sig per maakunta; DSL:n har ingen OR, så **en rad per region (och spår)**
   är det ärliga formatet — men det kräver en regionvokabulär.
3. Regiontoken-frågan (HD-015 Q3): VGR-precedenten använder strikt `eq` med engelskt namn
   (`"Västra Götaland"`). Förslag för FI: kanonisk engelsk namnform där etablerad —
   `Satakunta`, `Southwest Finland` (fi `Varsinais-Suomi`, sv `Egentliga Finland`) — dokumenterad
   i DATA-MODEL; alternativt finsk namnform som kanon. Kräver Human-val.

**Rekommendation:** vänta med regionalt FI till ett eget task efter HD-015 Q2/Q3; koda i så fall
per region × spår med `region`-`eq`-hardgate + `geography: ["FI"]`.

---

## 4. DK omspaning (2026-09-07) — fail-closed

Virksomhedsguiden-indexet (»Åben for ansøgninger«, 20 av 26 träffar lästa):

| Instrument | Status | Bedömning |
|---|---|---|
| Innobooster | öppen (kodad i T-024) | — |
| Grand Solutions, Erhvervsforsker, EUDP | öppna | kvar utanför enligt WP1-policy (stora konsortier / forskarinstrument / energinisch) |
| [Få styr på strategi, ledelse og fremtidens udfordringer](https://virksomhedsguiden.dk/content/ydelser/faa-styr-paa-strategi-ledelse-og-fremtidens-udfordringer/29b6b842-742f-459c-8b6d-08dd1291262f/) | öppen, frist **8 sep 2026** | **watch**: återkommande rådgivningscheck (upp till 75 000 kr hos erfaren rådgivare) — SMV:Digital-liknande mönster; kräver primärsideläsning + HD innan ev. `advisory`-rad |
| Industrisamarbejder om jordbaseret luftforsvar | öppen | watch: försvarsnisch (modningsförlopp ≤ 1 Mkr + tillskud ≤ 700 000 kr via Erhvervshusene) |
| Energy Cluster (14 sep), PFAS (15 sep), cirkulär omstilling, fødevarer/bioressourcer, Copenhagen Fintech (100 kkr), Innovation Camp Shanghai (30 kkr) | öppna/nyligen | kluster-/branschspecifika — utanför enligt WP1-policy |
| EIFO lån/egenkapital | öppen | inte bidrag |

**Slutsats DK:** ingen andrabatch-rad nu. Nästa nationella DK-pulje (Innobooster 2027 period 1,
beräknad jan 2027) täcks redan av `dk-innobooster-2026` (`recurring: true`). Tidigaste ev. nya
DK-rad blir rådgivningschecken om den visar sig återkomma — ny spaning krävs.

---

## 5. BF Deep Tech Accelerator / NIY — watch, ingen källa än

- **Primärt** (BF-nyhet 2026-01-21, hämtad 2026-09-07 via WP3): »Information about possible new
  calls for Deep Tech Accelerator funding will be provided later« och »The NIY funding … will most
  likely remain closed«.
- Idag (2026-09-07): ingen verifierad öppen DTA-call-sida hittades på businessfinland.fi
  (funding-sökningen + URL-sond → 404).
- **Sekundärt** (peony.ink, apr 2026): påstås permanent, tre faser, ≤ 400 k€/fas, call maj 2026 —
  **får inte användas**; bara en watch-trigger.

**Watch-triggter:** om/spana när en DTA-call-sida dyker upp under BF funding-sökning → ny källblad +
HD-fråga innan kodning.

---

## 6. Eurostars DK-medfinansiering — not på befintlig rad (HD-015 Q4)

WP1 (hämtat 2026-09-06) dokumenterade IFD:s nationella tak för danska Eurostars-partner:

> The maximum amount per Danish partner in international projects is EUR 300,000. Minimum amount
> is 50.000 EUR. The maximum amount for all Danish partners, if the project has two or more Danish
> partners, is EUR 500,000.

Det är DK-medfinansieringsvillkor på ett redan kodat EU-program — ingen ny rad. Förslag efter
HD-015 Q4: en mening i befintlig `eurostars.watchFor` (sv/en) + IFD-URL i `sources[]` + ny
`checkedOn`. Call 11 stängde 10 sep 2026, så noten måste tala om nästa call, inte påstå öppet.

---

## 7. HD-015-beslutsunderlag

| # | Fråga | Rekommenderat default |
|---|---|---|
| 1 | Andra batchen: koda **NO IPN** + **FI BF FoU (SMF/midcap)** som nästa två rader? | **Ja** — båda nationella, löpande/aktiva, strukturellt kodbara med dagens modell (NOK-belopp, EUR-regler, inga FX) |
| 2 | FI regionalt (yrityksen kehittämisavustus): koda nu eller vänta? | **Vänta** — tre parallella spår + per-maakunta-linjer; eget task efter att regionvokabulär valts |
| 3 | Regiontoken om regionalt FI koda senare: engelsk namnform där etablerad (`Satakunta`, `Southwest Finland`), annars finsk? | **Ja**, dokumentera i DATA-MODEL; strikt `eq` per T-019; en rad per region × spår |
| 4 | Eurostars DK-tak: lägga en watchFor-mening + IFD-källa på befintlig rad? | **Ja** — befintlig post, ingen ny rad; texten talar om nästa call |
| 5 | DK andra batchen: fail-closed (inga nya rader), rådgivningscheck + försvarssamarbete på watchlist? | **Ja** |

---

## 8. T-035 DoD

- [x] Källblad committed. Inga rader i `data/grants/`; inga katalogfakta ändrade.
- [x] NO IPN + FI BF FoU omhämtade från primärsidor 2026-09-07 med citat, datum och URL.
- [x] FI regionalt omhämtat; tre spår + regionsfråga dokumenterad; rekommendation = vänta.
- [x] DK omspanat mot officiellt index; fail-closed-slutsats med watchlist.
- [x] DTA/NIY: primärkällans »senare«/»troligen stängd« dokumenterad; sekundärkällor bara som
      watch-triggter, aldrig `sources[]`.
- [x] HD-015 öppnad i `HUMAN-DECISIONS.md` med rekommenderade defaults; inget default har
      agerats på.
- [x] `npm test` grönt efter bladet (docs-only): 130/130 under UTC, Europe/Stockholm,
      Pacific/Auckland.

Nästa steg efter HD-015: ev. nytt kodningstask (T-036) för godkända rader med samma protokoll
som T-024.
