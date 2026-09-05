# @salesos/grants — SalesOS Grants module

**Svenska** | [English below](#english)

Modul till SalesOS som hanterar **bidrag och ansökningar åt företag**: en kvalitetssäkrad
katalog av bidragstyper (nationella, EU, regionala, skatteincitament, rådgivning), en
regelbaserad matchningsmotor mot företagsprofiler och en generator för
ansökningsunderlag — allt på **svenska och engelska**.

Modulen kan användas på tre sätt:

1. **Bibliotek** – importeras i SalesOS (`import { matchGrants } from '@salesos/grants'`)
2. **Fristående HTTP-tjänst** – `npm start` (REST API, som SalesOS eller annat system anropar)
3. **CLI** – snabba körningar mot exempel- eller kunddata

## Kom igång

Kräver **Node.js ≥ 20.11** (rekommenderat: **22 LTS**, se `.nvmrc` — policyn är
beslutad i HD-003/HD-009; Node 18 är EOL sedan april 2025). CI kör matrisen
Node 20 × 22.

```bash
npm install        # endast devDependency: typescript (kör också prepare → build)
npm run build      # kompilerar src/ -> lib/
npm test           # node --test-sviten (katalog, matchning, deadline, utkast, API)
npm start          # startar API:et på port 3000
```

Vid git-beroende (`npm i github:GuyverX2/salesos-grants`) bygger `prepare`-steget
`lib/` automatiskt (HD-002-standard).

### VS Code

Öppna repot i VS Code ("File → Open Folder…") — `.vscode/` innehåller:

- **F5** = bygg + starta API:et med debug på `http://0.0.0.0:3100` (servern binder 0.0.0.0 och skriver ut sin adress — webbläsaren öppnar den)
- **Task: build / test** (`Ctrl+Shift+B`, `Terminal → Run Task…`)
- Två CLI-debugprofiler (matcha exempelbolag / generera utkast)
- Rekommenderade tillägg föreslås automatiskt (GitLens m.fl.)

Arbetar du med både detta repo och SalesOS-monorepot: lägg till båda mapparna i
en flermapps-workspace ("File → Add Folder to Workspace…") och spara som
`salesos.code-workspace`.

### CLI-exempel

```bash
node lib/cli.js list --lang sv
node lib/cli.js show vinnova-innovativa-startups-2026
node lib/cli.js match data/companies/example-sme.json --lang sv
node lib/cli.js draft data/companies/example-sme.json vinnova-innovativa-startups-2026 --lang en --out utkast.md
```

`example-sme.json` är ett helt **syntetiskt** testbolag (inga riktiga kunddata).

### API

| Metod | Sökväg | Beskrivning |
|---|---|---|
| GET | `/health` | Status + antal bidrag i katalogen |
| GET | `/v1/grants?lang=sv&type=eu` | Lista (filtrera på typ) |
| GET | `/v1/grants/:id?lang=en` | Ett bidrag i fullständig form |
| POST | `/v1/match` | `{ "company": {...}, "lang": "sv" }` → matchningar + följdfrågor |
| POST | `/v1/draft` | `{ "company": {...}, "grantId": "...", "lang": "en" }` → ansökningsutkast (markdown) |

Svar är alltid tvåspråkiga där det är innehåll (`{ "sv": ..., "en": ... }`) och
enkelpråkiga där `lang` valts.

## Hur matchningen fungerar

- Varje bidrag har **behörighetsregler** (`hard`/`soft`) utvärderade mot företagsprofilen.
- En **implicit geografiregel** (hård) gäller alltid: bidragets `geography` måste täcka
  företagets land — exempelvis blir ett danskt bolag `ineligible` för rena SE-bidrag.
  Saknas landet i profilen blir utfallet `unknown`, aldrig ett falskt avslag. Namngivna
  mängder (`EU`, `EEA`, `EUROSTARS`, `HE_ASSOCIATED`, `INTERREG_OKS`, `ANY`) underhålls
  på ett enda ställe: `src/engine/geo.ts`.
- Reglerna är strikta: `eq` jämför utan typblandning (booleskt mot booleskt, tal mot tal),
  `countIn`/`includesAny` räknar distinkta partnerländer och kan exkludera sökandens
  eget land (`excludeApplicantCountry`).
- Okända värden (t.ex. omsättning) ger status **needs-review** — aldrig tyst godkänt.
  `unknownSoftRules` berättar hur många mjuka krav som är oprövade.
- Hard-regel ej uppfylld → **ineligible**. Soft-regel ej uppfylld → **conditional**.
- Poäng 0–100 baseras på taggöverlapp + regelresultat; sortering på status, fas, poäng.
- `recommendation` renderas **per språk** — `sv` och `en` är varsin riktig text.
- Resultatet innehåller **följdfrågor** att ställa till företaget — perfekt för
  SalesOS-uppgifter och kunddialog.

## Lägg till ett nytt bidrag

Redigera `data/grants/<år>.json` (eller peka ut egen katalog med `SALESOS_GRANTS_DATA_DIR`).
**Validering sker vid inläsning** (`validateGrant`, kastar vid fel). Obligatoriska fält:
`id` (unikt, även mellan filer), `provider`, `name.sv/en`, `summary.sv/en`,
`type` (`national|eu|regional|tax|advisory`), `geography[]` (ISO-koder eller namngivna
mängder), `eligibility[]`, `bestFor.sv/en`, `watchFor.sv/en`, `fitTags[]`,
`phase` (1–3), `url`, `sources[]` (minst en källa) och `checkedOn` (ISO-datum).
Regler valideras per post: unikt `id` inom bidraget, icke-tomt `field`,
`op` ∈ `lte|gte|lt|gt|eq|between|exists|countIn|includesAny`, `severity` ∈ `hard|soft`,
`label.sv/en`, samt op-specifika krav (`between` kräver `min`+`max`; `eq` kräver
`value` (number|boolean); `lt/lte/gt/gte` kräver `value` eller `min`/`max`;
`countIn` kräver `values[]` + `min >= 1`; `includesAny` kräver `values[]`).
Se `docs/DATA-MODEL.md` för hela kontraktet.

## Arkitektur & datamodell

Se [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) och [docs/DATA-MODEL.md](docs/DATA-MODEL.md).
Bakgrundsmaterialet från första kundfallet ligger under [docs/background/](docs/background/)
(hanvisat internt; inget av det — eller riktiga kundprofiler — publiceras med npm-paketet,
se `files` i `package.json`).

## Ansvarsbegränsning

Belopp, villkor och datum hämtade från källor som kontrollerats 2026-09-04 och kan ändras.
Modulen är ett beslutsstöd — verifiera alltid aktuell utlysningstext hos bidragsgivaren.

---

# English

A SalesOS module for **managing grants and applications for companies**: a curated
catalog of funding types (national, EU, regional, tax incentives, advisory), a
rule-based eligibility engine matched against company profiles, and a generator for
application drafts — all in **Swedish and English**.

Three usage modes: **library** (import into SalesOS), **standalone HTTP service**
(`npm start`), or **CLI**.

## Quick start

```bash
npm install && npm run build && npm test && npm start
```

```ts
import { loadGrants, matchGrants, generateDraft } from '@salesos/grants';

const grants = loadGrants();
const result = matchGrants(companyProfile, grants, 'en');
const draft = generateDraft(companyProfile, result.matches[0].grant, 'en');
```

See the API table and matching rules above (identical for both languages).
Data lives in `data/grants/*.json` and `data/companies/*.json`; override the data
directory with `SALESOS_GRANTS_DATA_DIR`.

**Status:** v0.1.0 — seeded with the Swedish/EU funding landscape from our first customer
engagement (background material stays internal; test data is synthetic, see
`data/companies/example-sme.json`)
as of September 2026 (14 grants, sources included per entry).
