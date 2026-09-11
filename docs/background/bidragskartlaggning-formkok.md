# Bidragskartläggning & ansökningstyper — AI-baserad Kitchen Planner

> **Status:** HISTORICAL (sensitive) — retained for context only; package-excluded per HD-001; not product authority.
> **Reviewed:** 2026-09-11

> **SENSITIVE INTERNAL / HISTORICAL BACKGROUND.** Detta dokument är inte current product- eller
> katalogauthority och innehåller kundspecifikt bakgrundsmaterial. Det är exkluderat från
> npm/git-paketet enligt HD-001. Aktuell implementation finns i kod/tests; aktuella grantfakta
> kräver `data/grants/**` + `sources[]`/`checkedOn` och Human-godkännande.

**Formkök Sverige AB (formkok.se / småkök.se) — redovisning av tolkning och undersökning**

*Upprättad: 2026-09-04 · Utgångspunkt: mejltråd "Rawa fm sortiment småkök" (24–25 juni 2026) mellan Formkök och Mattias Liljenmalm*

---

## 1. Så uppfattar jag kundens önskemål

Kundens formulering — *"något i stil med projekt bidrag och ansökningar om olika typer"* — matchar exakt vad som efterfrågades i mejltråden: **"kartlägga vilka EU-bidrag och andra stöd som är aktuella"**. Jag tolkar uppdraget som tre delar:

1. **Kartläggning** — en översikt av vilka bidragstyper som finns och är aktuella just för detta projekt: nationella (Vinnova), EU-program (Eurostars, EIC, Horisont Europa, DIGITAL), regionala (ERUF/affärsutvecklingscheckar, Interreg) samt kompletterande finansiering (skatteincitament, Almi).
2. **Matchning** — bedömning av vilka som passar projektets nuläge, bolagets storlek och behovet av snabb finansiering av en MVP.
3. **Ansökningsunderlag "av olika typer"** — ett återanvändbart kärnpaket (projektbeskrivning, innovation, bakgrund, EU-nytta) som kan skräddarsys per utlysning. Mattias har redan påbörjat detta i mejlen och bedömt texten till **7,5/10** för EU-ansökan, med potential till **9–9,5/10** om redan genomförda resultat, mätbara siffror och europeisk samhällsnytta lyfts fram.

**Det detta inte primärt är:** banklån/riskkapital som huvudspår, privatpersoners bidrag, eller att sälja planner-plattformen som produkt (kunden anger explicit att den är intern).

---

## 2. Projektprofil — underlaget för all matchning

| Faktor | Läge (ur mejltråden) |
|---|---|
| **Företag** | Formkök Sverige AB, Göteborg (showroom på Husknuten). Säljer kök via hemsida, showroom, Blocket, Tradera; generalagent för smähus/attefallshus på SE/DK/FI/NO-marknaderna |
| **Projekt** | Intern AI-baserad kitchen planner: AI-rumsanalys, automatisk layout, material-/färgförslag, direkt prisindikation, koppling till produktion/logistik/installation — senare samma AI-motor för smähus, attefallshus och bastustugor |
| **Nuläge** | Passerat idéstadiet; prototyp påbörjad; ~950 000 kr investerat (intern kalkyl av nedlagda timmar). Nästa steg: färdigställa och testa MVP |
| **Problem som löses** | Manuell ritning/planering/offert är flaskhalsen — man hinner inte hantera alla inkommande kundcase trots dokumenterad efterfrågan |
| **Partners** | Köksproduktion: Stolkar.pl & Rawa FM (Polen). Bastu/attefallshus: Maudis (Litauen), DF Timber (Lettland). Underentreprenör för installation. Tydlig gränsöverskridande EU-dimension SE–PL–LT–LV |
| **Bevis på marknad** | 4 000+ handritade kök, tusentals CAD-ritningar, hundratals kök/garderober i stora upphandlingar, leverantörsnät i SE/PL/LT/LV |
| **Bidragshistorik** | Inga tidigare bidrag |
| **Ekonomi** | Begränsad likviditet → stödet behöver snabba på utvecklingen; långa utbetalningstider är ett problem att planera för |

**Styrkor att bygga ansökningarna på** (Mattias feedback): bevisad marknad + redan investerad tid = "inte testa en idé, utan skala upp ett etablerat bolag". **Svagheter**: oklar företagsstorlek/nyckeltal (avgör behörighet), begränsad likviditet (bidrag betalas oftast i efterhand), ingen tidigare bidragserfarenhet (starkare behov av rådgivning).

---

## 3. Kartläggning: aktuella bidragstyper 2026

### 3.1 Nationellt — Vinnova

| Program | Belopp | Viktiga datum (2026) | Passform |
|---|---|---|---|
| **Innovativa Startups 2026** — kunskapsintensiva, nystartade bolag | Upp till **500 000 kr**, projekttid max 9 mån | Öppen **1 sep 2026 – 12 jan 2027** | ⚠️ **Villkorlig.** Krav bl.a. aktiebolag <10 anställda, omsättning eller balansomslutning ≤10 Mkr, ingen utdelad vinst. Bolag äldre än 5 år kan söka med "intyg om stöd av mindre betydelse". Formköks nyckeltal måste kontrolleras först |
| **Avancerad digitalisering** (industridrivet program: AI-baserat beslutsstöd, tillämpad AI) | **2–10 Mkr**, max 50 % finansiering, 12–24 mån | Tidigare utlysning stängde jan 2026; nya utlysningar öppnas löpande | 🔶 **På sikt.** Kräver samverkan mellan minst två aktörer och industriell inriktning — passar bäst när MVP finns och kopplingen till köksproduktionen i Polen kan lyftas som AI-baserat beslutsstöd i tillverkningen |
| **Förberedelsebidrag inför internationella EU-ansökningar** ("Planning grant for international proposal") | ~**300 000 kr** | Öppnas löpande under året | ✅ **Bra verktyg** inför en Eurostars-/Horisont-ansökan 2027: betalar konsortiebyggande och ansökningsskrivande |

### 3.2 EU-program

| Program | Belopp | Viktiga datum (2026) | Passform |
|---|---|---|---|
| **Eurostars (call 11)** — FoU-projekt med internationellt konsortium lett av innovativt SMF | Upp till **5 Mkr** nationellt via Vinnova (krav: nettoomsättning/egna kapital ≥ hälften av sökt summa) | **Sista ansökningsdag 10 sep 2026 kl 14:00** — mycket närt. Nästa call beräknas vår 2027 | ✅ **Strategiskt bäst på sikt.** Konsortiumkravet (≥2 länder) uppfylls naturligt: Formkök (SE, huvudsökande) + AI-utvecklingspartner + t.ex. Rawa FM/Stolkar (PL). Polska/Litauiska/Lettlandska partners är Eurostars-länder. Realistiskt mål: call 12 (vår 2027) med förberedelsebidrag från Vinnova |
| **EIC Accelerator** (Horisont Europa) | Grant upp till **2,5 M€** + option på egenkapital 1–15 M€ | Kort ansökan lämnas löpande; nästa cutoff **4 nov 2026** | 🔶 **Långsiktigt.** Kräver deep tech-karaktär, TRL 5–6+ och marknadssprängkraft; succeedrat 5–7 %. För krävande för en intern planner i dagsläget, men relevant om bolaget senare säljer AI-plattformen som produkt |
| **DIGITAL (EU-programmet för digitalt Europa) + svensk medfinansiering** | Medfinansiering av svenska deltagare; Sverige stärker satsningen med **100 Mkr/år 2026–** | Intresseanmälan till Digg/Vinnova löpande | 🔶 **Bevaka.** Inom AI-området, oftast större konsortium med offentliga aktörer |
| **Horisont Europa kluster 4 (digital industri)** | Stora konsortieprojekt (miljonbelopp i €) | Arbetsprogram 2026–2027 utlysningar | 🔶 Samma som ovan — realistiskt först med ett starkare konsortium; förberedelsebidrag från Vinnova är ingången |

### 3.3 Regionala / ERUF

| Stöd | Belopp | Viktiga datum (2026) | Passform |
|---|---|---|---|
| **Affärsutvecklingscheckar** (ERUF-finansierat, hanteras regionalt) | 50 % av kostnad för extern kompetens (konsult/projektanställning), typiskt **50 000–250 000 kr** | Varierar per region — t.ex. Region Stockholm öppnar **7–27 sep 2026**. I Västra Götaland: kontrollera aktuell omgång hos Region Västra Götaland/Tillväxtverket (verksamt.se) | ✅ **Snabbast vinst.** Inriktningarna (digitalisering/AI och internationalisering) stämmer exakt: köpa in AI-/utvecklingskompetens eller marknadsstrategi för DK/NO/FI. Krav typiskt 1–49 anställda, omsättning 1–100 Mkr, god ekonomi, ≤2 Mkr statligt stöd senaste 3 åren (de minimis) |
| **Interreg Öresund-Kattegat-Skagerrak, omgång 2026:2** — "Innovation och entreprenörskap" (marknadsnära utveckling i företag) | Ofta 50–60 % av projektkostnad | **10 aug – 11 sep 2026**; omgångar återkommer ca 2×/år | ✅ **Bra på sikt.** Passar generalagentur­modellen i DK/NO (Finland ingår ej i programområdet). Kräver partner i ≥2 programländer — t.ex. dansk/norsk agent eller branschorganisation. I år är fönstret i praktiken för kort |
| **ERUF-projekt via Tillväxtverket** (exempel: "Öka digitaliseringen…" Småland & Öarna, 13 aug–29 sep 2026) | 40 % av kostnad, övriga 60 % medfinansiering | Regionsspecifika utlysningar — bevaka tillvaxtverket.se/verksamt.se för Västra Götaland | 🔶 Större projekt, kräver ofta att en företagsfrämjande aktör/region är sökande. relevant som samverkansväg |

### 3.4 Skatteincitament (löpande, inget beslut krävs)

| Instrument | Effekt | Kommentar |
|---|---|---|
| **Forskningavdraget (FoU-avdrag)** i arbetsgivardeklarationen | **20 %** av FoU-personalens löner som minskade arbetsgivaravgifter, max 3 Mkr/månad per koncern | Kan omfatta systematiskt utvecklingsarbete som AI-plannern. Kräver dokumenterat FoU-arbete och att projektet har kommersiellt syfte. Står oftast i konflikt med att kostnaderna samtidigt är bidragsfinansierade — samordna med revisorn |
| **Nytt incitament på väg** (SOU 2026:1) | Förslag: förhöjt kostnadsavdrag 300 % eller återbetalningsbar skattereduktion för FoU-löner | Bevaka lagstiftning under 2026–2027 |

### 3.5 Kompletterande finansiering & gratis stöd (inte bidrag, men del av strategin)

- **Almi Företagspartner Västsverige**: förstudiemedel (25–50 tkr), företags-/innovationslån, riskkapital via Almi Invest — snabbare än bidrag, naturlig brygga medan bidragen väntas.
- **EDIH — europeiska digitala innovationshubbar (kostnadsfria tjänster för SMF)**: Digital mognadsbedömning, AI-rådgivning och testmiljöer. Relevanta i Sverige: **DigIT Hub Sweden** (AI för SMF), **AM-EDIH Göteborg** (Chalmers, lokal i Göteborg), **MIGHTY EDIH** (tillverkningsindustri).
- **EU SME Support (eusme.se)**: kostnadsfri rådgivning om EIC Accelerator, Eurostars m.fl. — drivs för Vinnova/Tillväxtverket/Energimyndigheten.
- **Business Region Göteborg / Enterprise Europe Network**: rådgivning och partnermatchning inför internationella ansökningar.

---

## 4. Prioriterad strategi

**Fas 1 — direkt (september–december 2026):**
1. Kontrollera behörighet (nyckeltal: omsättning, antal anställda, bolagsålder, utdelning) mot **Innovativa Startups 2026** (öppen t.o.m. 12 jan 2027) — en av de få större nationella utlysningarna som öppnar just nu.
2. Ta reda på om en omgång **affärsutvecklingscheck** öppnar i Västra Götaland i höst — snabbast väg till extern AI-/utvecklingskompetens med 50 % subvention.
3. Tillämpa **FoU-avdraget** löpande på utvecklingspersonalen (i samråd med revisor).
4. Kontakta **EU SME Support / Almi VG** för rådgivning — gratis och tar bort first-timer-risken.

**Fas 2 — höst/vinter 2026:**
5. Bygg klart **masteransökan** (se avsnitt 5) enligt Mattias feedback: redan genomförda resultat först, mätbara siffror, EU-nytta — målbild 9–9,5/10.
6. Sök Vinnovas **förberedelsebidrag (~300 tkr)** för att bygga konsortium (Formkök SE + AI-partner + Rawa FM/Stolkar PL) inför **Eurostars call 12 (vår 2027)**.
7. Bevaka nästa omgång **Interreg ÖKS** (våren 2027) med dansk/norsk partner kring generalagenturerna.

**Fas 3 — 2027 och framåt:**
8. **Eurostars** (upp till 5 Mkr) med baltisk/polsk produktionspartner.
9. **Vinnova Avancerad digitalisering** (2–10 Mkr) när MVP finns — lyft AI-baserat beslutsstöd kopplat till köksproduktion.
10. Evt. **EIC Accelerator/DIGITAL** om plannern i förlängningen ska säljas som produkt.

> **Viktigt med likviditetsbilden:** bidrag utbetalas i efterhand mot kostnadsredovisning. Planera kassaflödet så att projektstart inte förutsätter direktutbetalning — där kan Almi-lån eller övergångsfinansiering behövas.

---

## 5. Ansökningspaketet "av olika typer" — struktur att bygga

En master-beskrivning som skräddarsys per utlysning (Vinnova vill ha svensk projektförståelse, EU vill ha EU-nytta, region vill ha regional nytta):

1. **Projektbakgrund (först!)** — bevisad marknad och redan genomfört arbete: 4 000+ ritade kök, tusentals CAD-ritningar, hundratals upphandlingar, 950 tkr investerat, leverantörsnät i 4 länder, showroom + flerkanalsförsäljning, påbörjad AI-prototyp. *"Inte testa en affärsidé — digitalisera och skala en etablerad verksamhet."*
2. **Problem & behov** — manuell planering/offert = flaskhals; dokumenterad efterfrågan via hemsida/showroom/Blocket/Tradera.
3. **Innovation** — AI genom hela värdekedjan (idé → prisindikation → produktionsunderlag → installation), koppling till verkliga produktdatabaser, skalar till samma motor för smähus/attefallshus/bastu.
4. **Mål & mätbara resultat** — t.ex. minskad tid/offert, ökat antal hanterade kundcase, konverteringsgrad, offertledtid (siffror behöver tas fram ur verksamheten).
5. **Projektplan MVP** — arbetspaket, tidplan (snabb lansering → test med verkliga kunder → vidareutveckling), budget.
6. **Konsortium & roller** — Formkök (huvudpart), AI-utvecklingspartner, produktionspartners PL/LT/LV, installationsentreprenör.
7. **EU-nytta** — digitalisering av europeisk tillverkningsindustri, exportmöjligheter för svenska företag, konkurrenskraft hos europeiska leverantörer, arbetstillfällen inom försäljning/produktion/installation.
8. **Affärsplan & spridning** — hur plannern skapar lönsamhet internt och möjlig framtida produktsättning.

---

## 6. Kontrollfrågor till kunden (för att låsa tolkningen)

1. **Omfattning:** vill kunden ha kartläggning + prioritering (denna rapport), eller även att ansökningar skrivs och lämnas in av oss?
2. **Nyckeltal:** omsättning, balansomslutning, antal anställda, bokslutsår och bolagsålder för Formkök Sverige AB — avgör behörigheten för Innovativa Startups och checkarna.
3. **Tid & kassaflöde:** hur snabbt behövs medel, och finns bandbredd för medfinansiering i efterhand (typiskt 50 %)?
4. **Internationellt:** är kunden öppen för konsortium med polsk/baltisk partner (Eurostars/Interreg) och att då även förbinda sig till internationella projektregler?
5. **FoU-underlag:** finns dokumenterad tidsredovisning för de 950 tkr (behövs både för berättelsen och ev. FoU-avdrag)?

---

## 7. Källor (kontrollerade 2026-09-04)

- Vinnova — Innovativa Startups 2026 (öppen 1 sep 2026–12 jan 2027): vinnova.se/e/innovativa-startups · info: innovation.lu.se/evenemang/infotraff-om-vinnovas-utlysning-innovativa-startups-2026
- Vinnova — Eurostars hösten 2026 (call 11), sista dag 10 sep 2026: vinnova.se/e/eurostars/eurostars-hosten-2026-call-11
- Vinnova — Tillämpad AI för industrin (Avancerad digitalisering): vinnova.se/e/avancerad-digitalisering-industriell-2024-04161 · avanceraddigitalisering.se
- Vinnova — svensk medfinansiering till DIGITAL-programmet (jan 2026): vinnova.se/nyheter/2026/01
- EIC Accelerator 2026 cut-offs (7 jan, 4 mar, 6 maj, 8 jul, 2 sep, 4 nov): eic.ec.europa.eu
- Interreg Öresund-Kattegat-Skagerrak, ansökningsomgång 2026:2 (10 aug–11 sep 2026): interreg-oks.eu
- Tillväxtverket — utlysningar ERUF (t.ex. Småland & Öarna 2026:2): tillvaxtverket.se/sokfinansiering · verksamt.se
- Affärsutvecklingscheckar (exempel Region Stockholm, 7–27 sep 2026): regionstockholm.se
- Skatteverket — Forskningsavdrag: skatteverket.se/foretag/arbetsgivare/forskningsavdrag · SOU 2026:1 (regeringen.se)
- EDIH i Sverige: european-digital-innovation-hubs.ec.europa.eu/edih-catalogue/countries/sweden
- EU SME Support: eusme.se · Almi: almi.se

*Observera: belopp, villkor och datum kan ändras — kontrollera alltid aktuell utlysningstext före ansökan.*
