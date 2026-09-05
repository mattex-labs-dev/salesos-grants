# @salesos/grants — SalesOS Grants module

**Svenska** | [English below](#english)

Modul till SalesOS som hanterar **bidrag och ansökningar åt företag**: en kvalitetssäkrad
katalog av bidragstyper (nationella, EU, regionala, skatteincitament, rådgivning), en
regelbaserad matchningsmotor mot företagsprofiler och en generator för
ansökningsunderlag — allt på **svenska och engelska**.

Modulen kan användas på fyra sätt:

1. **Agentkonsol** – `npm start` och öppna `http://localhost:3000` (sex specialistagenter, SV/EN)
2. **Bibliotek** – importeras i SalesOS (`import { matchGrants, orchestrate } from '@salesos/grants'`)
3. **Fristående HTTP-tjänst** – samma process som konsolen (REST API)
4. **CLI** – snabba körningar mot exempel- eller kunddata

## Kom igång

```bash
npm install        # endast devDependency: typescript
npm run build      # kompilerar src/ -> lib/
npm test           # röksvar (katalog, matchning, deadline, utkast, API)
npm start          # startar API:et på port 3000
```

### VS Code

Öppna repot i VS Code ("File → Open Folder…") — `.vscode/` innehåller:

- **F5** = bygg + starta API:et med debug på `http://127.0.0.1:3100` (öppnas i webbläsaren)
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
node lib/cli.js match data/companies/formkok.example.json --lang sv
node lib/cli.js draft data/companies/formkok.example.json vinnova-innovativa-startups-2026 --lang en --out utkast.md
node lib/cli.js briefing data/companies/formkok.example.json --lang sv
node lib/cli.js reminders --days 14
```

Exempelbolag: `formkok` (nyckeltal saknas → needs-review), `nordic-spark` (komplett SMF → behörig), `vastkust-industri` (stort bolag → de flesta hard-regler faller).

### Agentkonsol

`npm start` serverar en tvåspråkig SPA på `/`:

| Agent | Vy | Gör |
|---|---|---|
| Översikten | `#/` | KPI, briefing, nästa steg |
| Kartläggaren | `#/catalog` | katalog med sök och typfilter |
| Matcharen | `#/match` | status, poäng, regler, följdfrågor |
| Skrivaren | `#/draft` | markdown-utkast, kopiera/ladda ner |
| Bevakaren | `#/watch` | deadlines inom 14/30/45/90 dagar |
| Pipen | `#/pipeline` | ansökningsstatus per företag × bidrag |

Byt språk med SV/EN i sidomenyn. Redigera nyckeltal under **Företag** – okända värden ger aldrig tyst godkänt.

### API

| Metod | Sökväg | Beskrivning |
|---|---|---|
| GET | `/` | Agentkonsol (SPA) |
| GET | `/health` | Status + antal bidrag, företag, agenter |
| GET | `/v1/grants?lang=sv&type=eu&q=` | Lista (typ + fritext) |
| GET | `/v1/grants/:id?lang=en` | Ett bidrag i fullständig form + urgency |
| GET/POST | `/v1/match` | `company` eller `companyId` → matchningar + följdfrågor |
| GET/POST | `/v1/draft` | `company`/`companyId` + `grantId` → markdown |
| GET/POST | `/v1/orchestrate?companyId=` | Alla agenter i ett anrop |
| GET | `/v1/reminders?days=14` | Öppna fönster som stänger inom N dagar |
| GET/PUT | `/v1/companies/:id` | Företagsprofil (seed + runtime) |
| GET/POST/PATCH | `/v1/applications` | Pipeline per företag × bidrag |
| GET | `/v1/briefing?companyId=` | Talbar lägesbild |
| GET | `/v1/strategy?companyId=` | Fasplan 1–3 + de minimis + rapportmarkdown |
| GET | `/v1/aid?companyId=` | De minimis-utrymme (2 Mkr SE / 300 k€ EU) |
| GET | `/v1/calendar.ics?days=14` | iCalendar med deadlines |
| GET | `/v1/report?companyId=` | Strategirapport som markdown |
| GET | `/v1/compare?ids=a,b&companyId=` | Sidoställd matchning |
| GET/POST | `/v1/reminders/dispatch` | Webhook-dry-run (POST `{ "dryRun": false }` skickar) |
| GET/POST | `/v1/webhooks` | Prenumerera på deadline-trösklar |

Svar är alltid tvåspråkiga där det är innehåll (`{ "sv": ..., "en": ... }`) och
enkelpråkiga där `lang` valts.

## Hur matchningen fungerar

- Varje bidrag har **behörighetsregler** (`hard`/`soft`) utvärderade mot företagsprofilen.
- Okända värden (t.ex. omsättning) ger status **needs-review** — aldrig tyst godkänt.
- Hard-regel ej uppfylld → **ineligible**. Soft-regel ej uppfylld → **conditional**.
- Poäng 0–100 baseras på taggöverlapp + regelresultat; sortering på status, fas, poäng.
- Resultatet innehåller **följdfrågor** att ställa till företaget — perfekt för
  SalesOS-uppgifter och kunddialog.

## Lägg till ett nytt bidrag

Redigera `data/grants/<år>.json` (eller peka ut egen katalog med `SALESOS_GRANTS_DATA_DIR`).
Varje post måste ha `id`, `name.sv/en`, `summary.sv/en`, `eligibility[]`, `url` och `sources`.
Validering sker vid inläsning.

## Arkitektur & datamodell

Se [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) och [docs/DATA-MODEL.md](docs/DATA-MODEL.md).
Bakgrundsmaterialet från första kundfallet (Formkök) ligger under
[docs/background/](docs/background/).

## Ansvarsbegränsning

Belopp, villkor och datum hämtade från källor som kontrollerats 2026-09-04 och kan ändras.
Modulen är ett beslutsstöd — verifiera alltid aktuell utlysningstext hos bidragsgivaren.

---

# English

A SalesOS module for **managing grants and applications for companies**: a curated
catalog of funding types (national, EU, regional, tax incentives, advisory), a
rule-based eligibility engine matched against company profiles, and a generator for
application drafts — all in **Swedish and English**.

Four usage modes: **agent console** (`npm start`, open `/`), **library**
(import into SalesOS), **standalone HTTP service**, or **CLI**.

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

**Status:** v0.1.0 — seeded with the Formkök case and the Swedish/EU funding landscape
as of September 2026 (13 grants, sources included per entry).
