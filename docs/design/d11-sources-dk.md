# D11 källblad — Danmark

> **Status:** HISTORICAL (source evidence snapshot, fetched 2026-09-06) — evidence for the encoded DK row; not a runtime source.
> **Reviewed:** 2026-09-11

_Hämtad **2026-09-06**. Inga poster i `data/`. Citat är från primärsidor.
Belopp/datum här är **spaningsanteckningar**, inte katalogfakta — kodning kräver
HD-012 + Human ✔ på raden (samma protokoll som HD-005)._

Ägare: Arena-session `01a07461` (T-020 WP1). Plan: `d11-nordic-catalog-investigation.v1.md`.

**Index (inte primärregel):** [Virksomhedsguiden — Søg lån og tilskud til din produktudvikling](https://virksomhedsguiden.dk/content/temaer/skab-nye-produkter-og-services/ydelser/soeg-laan-og-tilskud-til-din-produktudvikling/97f42f75-90b8-4d2e-9bb0-591ba4ad54bb/) listade Innobooster som «Åben for ansøgninger» 2026-09-06. Används bara för att *hitta* URL:er.

**Sekundärkällor som inte får bli `sources[]`:** findfonden.dk, fondsmatch.dk, innovayt.eu, heyfunding.dk, nordicinnovators.dk, danskerhverv.dk.

---

## Sammanfattning

| id-förslag | provider | primär-URL | hämtad | typ | geography | kodas? |
|---|---|---|---|---|---|---|
| `dk-innobooster-2026` | Innovationsfonden | [4. pulje 2026](https://innovationsfonden.dk/da/p/innobooster/innobooster-4-pulje-2026) + [retningslinjer De minimis maj 2026 (PDF)](https://innovationsfonden.dk/sites/default/files/2026-05/Innobooster%20retningslinjer%20De%20minimis%20%28Maj%202026%29.pdf) | 2026-09-06 | national | `["DK"]` | **nej nu.** Första DK-flaggskepp *efter* HD-012 + rad-✔ |
| `dk-innofounder-2026` | Innovationsfonden | [efterår 2026](https://www.innovationsfonden.dk/da/p/innofounder/innofounder-efteraar-2026) | 2026-09-06 | national | `["DK"]` | nej — fönster stängt vid hämtning; person/founder-instrument, inte typiskt etablerat SMF |
| *(befintlig `eurostars`)* | EUREKA / IFD nationell kontakt | [Preannouncement Call 11](https://innovationsfonden.dk/en/p/international-collaborations/preannouncement-eurostars-3) | 2026-09-06 | eu | redan `["EU"]` | **duplicera inte.** Ev. DK-medfinansieringsnot i befintlig posts `watchFor` efter egen HD-rad |
| SMV:Digital | Erhvervsstyrelsen | *ingen öppen 2026-primärsida hittad* | 2026-09-06 | — | — | **nej — lucka** |
| EIFO | EIFO | virksomhedsguiden lån/egenkapital | 2026-09-06 | advisory | — | nej i v1 (lån/ägarandel, jfr Almi) |
| EUDP m.fl. nisch | diverse | virksomhedsguiden-index | 2026-09-06 | — | — | nej i första batch (branchnisch) |

---

## 1. `dk-innobooster-2026` — första DK-kandidaten

### Primärkällor (2026-09-06)

| Roll | URL | Sidans status vid hämtning |
|---|---|---|
| Aktuell pulje | https://innovationsfonden.dk/da/p/innobooster/innobooster-4-pulje-2026 | Sidhuvud: **«Ansøgningsfrist 15. oktober 2026, kl 12:00»** (öppen) |
| Engelsk spegel | https://innovationsfonden.dk/en/p/innobooster/innobooster-4th-pool-2026 | **«Deadline: 15 October 2026, at 12:00 noon»** |
| Programnav (hub) | https://www.innovationsfonden.dk/da/p/innobooster/innobooster-3 | **«Lukket for ansøgninger»** — *inte* `url` för katalogen; puljesidan vinner |
| Stängd pulje 3 | https://innovationsfonden.dk/da/p/innobooster/innobooster-3-pulje-2026 | «Lukket for ansøgninger» (period 3: 27 maj – 6 aug) |
| Årsöversikt | https://innovationsfonden.dk/da/news-article/saadan-investerer-innovationsfonden-i | 12 dec 2025; perioder 1–4 2026 |
| Bindande regel | PDF De minimis maj 2026 + PDF GBER maj 2026 (länkade från puljesidan). Sidan: *«Retningslinje-dokumentet er juridisk gældende. Ved evt. afvigelser fra teksten på hjemmesiden er det retningslinje-dokumentet, der er gældende.»* |

### Vad källan säger (citat, inte parafras av konsult)

Från 4. pulje 2026 (da), hämtad 2026-09-06:

> Danmarks små og mellemstore virksomheder, herunder iværksættervirksomheder. Du skal have et CVR-nummer og ENTEN have tiltrukket 100.000 i kapital inden for de seneste 3 år ELLER have en bruttofortjeneste min. 250.000 DKK i et af den seneste 3 offentliggjorte årsregnskaber.

> Man kan søge fra 200.000 kr. og op til 5 mio. kr. Innoboosters bidrag kan maksimalt udgøre 35% af et projekts samlede udgifter.

> Åbningsperiode … Periode 4: 20. august 2026 – 15. oktober … Din ansøgning skal indsendes inden kl 12:00 middag.

> Virksomheden skal opfylde EUs SMV-krav … under 250 ansatte … årlig omsætning på højst 50 mio. EUR, eller … balance på max. 43 mio. EUR.

> Et Innobooster-projekt må maksimalt vare 24 måneder.

> Innobooster kan ikke give bevilling til: Virksomheder under tvangsopløsning, konkurs … ejet med mere end 50 procent af stat, regioner eller kommuner …

Årsnyheten (12 dec 2025) bekräftar samma period 4 och att «Excellence-ansøgninger» är borttagna 2026; minimibetyg höjt 3,5 → 4,0. **PDF:en är den bindande källan vid kodning** — webbsidan får inte vinna vid avvikelse.

### Föreslagen kodning *efter* HD-012 + rad-✔ (inte utförd)

| Fält | Förslag | Varför det väntar |
|---|---|---|
| `id` | `dk-innobooster-2026` | — |
| `geography` | `["DK"]` | Implicit geo-regel döljer posten för SE-kunder |
| `type` | `national` | — |
| `url` | 4. pulje-sidan (inte hubben som sade «lukket») | Hub vs pulje motstridiga 2026-09-06 |
| `applicationWindow` | `opens: 2026-08-20`, `closes: 2026-10-15`, `recurring: true`, note med övriga 2026-perioder + «kl. 12:00» | Motorn stänger 23:59 Stockholm (T-002). DK 12:00 = samma kalenderdag, men *timmen* är fel — samma klass som Vinnova 14:00. Dokumentera i `note`, ändra inte motorn |
| `amount` | DKK 200_000–5_000_000, rate 0.35 | **HD-012 Q2:** enum är bara SEK/EUR. Default: belopp i `amount.note`, ingen påhittad FX |
| `eligibility` | `employees lte 249` (EU-SMF) som soft/hard TBD | Omsättning 50 M€ / brutto 250 kDKK / kapital 100 kDKK **kan inte** prövas mot SEK-fält (HD-012 Q3) → `watchFor` |
| `sources[]` | pulje-URL + båda PDF:erna + årsnyheten | `checkedOn: 2026-09-06` |
| `phase` | 1 (öppen vid spaningen) | Om kodning sker efter 15 okt 2026: phase 2 + nästa års perioder |

### Luckor innan ✔

1. PDF De minimis / GBER maj 2026 är **inte** genomlästa sid-för-sid i denna WP (fetch av PDF via sandbox-TLS misslyckades; bara sidans länk + titel). Kodning utan PDF-läsning = brott mot «bindande dokument vinner».
2. Hub «lukket» vs pulje «frist 15 okt» — katalogens `url` **måste** vara puljesidan.
3. Inga maskinella DKK-trösklar (HD-012).
4. Temafördelning period 3–4 (32/36/32 %) är budgetpolitik, inte behörighet — `watchFor`, inte regel.

**Rekommendation:** första (och enda) DK-post i WP6-batchen.

---

## 2. `dk-innofounder-2026` — inte första batch

Primär: https://www.innovationsfonden.dk/da/p/innofounder/innofounder-efteraar-2026 (2026-09-06) — **«Lukket for ansøgninger»**.

Citat:

> Iværksættere med en innovativ idé, som har afsluttet en videregående uddannelse. … 27.500 DKK i månedligt tilskud (udbetales 12 gange) + 100.000 i udviklingstilskud.

> Virksomheden: må højest være 5 år gammel på bevillingstidspunktet. … I skal have stiftet en virksomhed med dansk CVR nummer, når Innofounder-forløbet starter (ikke nødvendigt når ansøgningen indsendes).

Sidan visar «35. august 2026» som ansökningsfrist — **uppenbart CMS-fel** (ingen 35:e). Kodas **inte**. Använd PDF `Innofounder retningslinjer_DK_01.07.26.pdf` den dag posten ev. tas in.

Person/founder-stipendium, inte SMF-FoU. Utanför HD-012 Q6:s tre flaggskepp.

---

## 3. Eurostars — duplicera inte

Befintlig katalogpost `eurostars` (`geography: ["EU"]`, fönster 2026-07-09–2026-09-10, Call 11) täcker redan DK-sökande via implicit geo.

IFD:s [Preannouncement: Eurostars 3 Call 11](https://innovationsfonden.dk/en/p/international-collaborations/preannouncement-eurostars-3) (hämtad 2026-09-06 via sökindex; deadline på sidan «10 September 2026, at 2:00 pm») anger **nationellt tak**:

> The maximum amount per Danish partner in international projects is EUR 300,000. Minimum amount is 50.000 EUR. The maximum amount for all Danish partners, if the project has two or more Danish partners, is EUR 500,000.

Det är **DK-medfinansieringsvillkor**, inte ett nytt program. Förslag efter egen mini-HD: lägg en mening i befintlig `eurostars.watchFor` (sv/en) + IFD-URL i `sources[]`. **Inte** en rad i `dk-2026.json`.

Call 11 stänger 10 sep 2026 — tre dagar efter denna spaning. Om kodning av noten sker senare är fönstret stängt; noten ska då tala om nästa call, inte påstå öppet.

---

## 4. SMV:Digital — lucka (ingen primär 2026-pulje)

- Virksomhedsguiden visade (sökhit, pageAge 2026-04-23) «Lukket for ansøgninger d. 27. juni 2025» för 100 000 kr rådgivning, med länk «Læs mere hos SMV:Digital».
- Erhvervsstyrelsen-träffar på `erhvervsstyrelsen.dk` om SMV:Digital är **2019–2022**.
- Dansk Erhverv 2026-02 (sekundär) påstod puljer 2–15 mar 2026 — **får inte användas**.

**Fail-closed:** ingen post. Ny spaning mot `erhvervsstyrelsen.dk` / `smvdigital.dk` / virksomhedsguiden krävs om Human vill ha digitaliseringscheck-motsvarigheten.

---

## 5. Medvetet utanför v1

| Instrument | Varför inte |
|---|---|
| EIFO lån/ägarandel | Inte bidrag (Virksomhedsguiden märker «Lån» / «Investering») |
| EUDP | Energiteknik-nisch |
| Erhvervsforsker / Grand Solutions | Forskar-/stora konsortier; Grand Solutions är IFD:s stora FoU, inte SMF-voucher |
| Cirkulär omställning / klynge-puljer på Virksomhedsguiden | Tidsbegränsade, branschspecifika; `checkedOn`-skuld |
| Interreg ÖKS | Redan i `2026.json` med `geography: ["SE","DK","NO"]` |

---

## 6. WP1 DoD

- [x] Källblad committed. Inga rader i `data/grants/`.
- [x] Innobooster: primär puljesida + bindande-PDF-länk + hub-motsägelse dokumenterad.
- [x] SMV:Digital: lucka, inte gissning från Dansk Erhverv.
- [x] Eurostars: ingen dubblett; IFD-tak noterat som *befintlig-post*-kandidat.
- [x] Innofounder: stängd + CMS-datumfel flaggat, inte kodat.
- [x] Alla tal ovan är citat med URL + datum — Human ✔ krävs före JSON.

Nästa «kör nästa» = **WP2 källblad Norge** (NORSIS förblir stängd).
