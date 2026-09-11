# Catalog freshness and rollover report (T-028)

> **Status:** OUTDATED (point-in-time)
> Do not use this document as the current source of truth — since 2026-09-11 (T-039) the same
> question is answered by `node lib/cli.js freshness` and `GET /v1/freshness`, computed from the
> live catalog. Kept as the 2026-09-07 snapshot.

_Date: 2026-09-07_

_Scope: report-only audit of the current catalog; no `data/grants/**` changes._

## Executive summary

- Catalog size: **16** grant rows loaded through `loadGrants()`.
- Source protocol: **16/16** rows have `sources[]` and `checkedOn`.
- Freshness: **16/16** rows were checked within the last 3 days (`checkedOn` = 2026-09-04, 2026-09-05 or 2026-09-07).
- Stale-source buckets: **0** rows older than 30/60/90 days.
- Imminent windows: **3** rows close within 7 days from the probe time.
- Future opening: **1** row is not open yet (`vinnova-innovativa-startups-2026`, opens 2026-10-12).
- Rolling/no-window rows: **10** rows have no dated `applicationWindow` and should stay on a recurring source-review cadence.
- No catalog row is changed by this report. Any date/source correction still requires source evidence and Human approval before editing `data/grants/**`.

## Probe evidence

The report was produced from the built package API, not by raw JSON parsing:

```bash
node - <<'NODE'
const { loadGrants, computeUrgency } = require('./lib');
const now = new Date('2026-09-07T10:00:00+02:00');
const today = Date.UTC(2026, 8, 7);
function ageDays(iso) {
  return Math.floor((today - Date.parse(`${iso}T00:00:00Z`)) / 86400000);
}
const grants = loadGrants();
console.log(JSON.stringify(grants.map((g) => ({
  id: g.id,
  checkedOn: g.checkedOn,
  ageDays: ageDays(g.checkedOn),
  opens: g.applicationWindow?.opens ?? '',
  closes: g.applicationWindow?.closes ?? '',
  urgency: computeUrgency(g, 'sv', now),
  sources: g.sources.length,
})), null, 2));
NODE
```

Verification around the report work: required reset/install/test leg before T-028 was green:
`npm test` → **62 pass / 0 fail / 0 todo** + legacy smoke (`16 grants`).

## Freshness by `checkedOn`

| `checkedOn` | Age on 2026-09-07 | Rows |
|---|---:|---|
| 2026-09-07 | 0 days | `vinnova-test-demo-smf-2026`, `energimyndigheten-cetpartnership-2026` |
| 2026-09-05 | 2 days | `vinnova-innovativa-startups-2026`, `vinnova-planning-grant`, `eurostars`, `eic-accelerator`, `vgr-digitaliseringscheck`, `vgr-internationaliseringscheck`, `interreg-oks`, `horizon-europe` |
| 2026-09-04 | 3 days | `vinnova-avancerad-digitalisering`, `eu-digital-programme`, `eruf-regionala-projekt`, `fou-avdrag`, `almi-finansiering`, `edih-sverige` |

### Source-count notes

| Source count | Rows |
|---:|---|
| 2 sources | `vinnova-innovativa-startups-2026`, `vinnova-avancerad-digitalisering`, `energimyndigheten-cetpartnership-2026`, `eurostars`, `eic-accelerator`, `vgr-internationaliseringscheck`, `edih-sverige` |
| 1 source | `vinnova-test-demo-smf-2026`, `vinnova-planning-grant`, `eu-digital-programme`, `vgr-digitaliseringscheck`, `interreg-oks`, `eruf-regionala-projekt`, `fou-avdrag`, `almi-finansiering`, `horizon-europe` |

Single-source rows are not automatically wrong: a primary-source page can be enough. They are
listed here only so a future data steward can prioritise a second-source or refreshed-source
check if the row becomes customer-critical.

## Window urgency buckets

Probe time: `2026-09-07T10:00:00+02:00`.

| Bucket | Rows | Notes |
|---|---|---|
| Closes within 7 days | `vinnova-test-demo-smf-2026` (2 days), `eurostars` (4 days), `interreg-oks` (5 days) | Highest source-review priority because customer advice is time-sensitive. |
| Closes within 30 days | Same 3 rows | No additional 8–30 day rows. |
| Closes within 60 days | Above + `energimyndigheten-cetpartnership-2026` (32 days), `eic-accelerator` (59 days) | Review in September before recommending long-form work. |
| Closes within 90 days | Same 5 rows | No extra 61–90 day rows. |
| Future opening | `vinnova-innovativa-startups-2026` (opens 2026-10-12, 35 days) | Check source again before opening week. |
| Rolling/no dated window | 10 rows | See recurring-window gaps below. |

## Rolling/no-window rows

These rows currently compute as rolling applications because `applicationWindow` has no dated
`opens`/`closes` value in the catalog.

| Row | Provider | Type | Phase | Freshness note |
|---|---|---|---:|---|
| `vinnova-avancerad-digitalisering` | Vinnova / Avancerad digitalisering | national | 3 | Checked 2026-09-04; rolling/high-value innovation source should be rechecked at least monthly. |
| `vinnova-planning-grant` | Vinnova | national | 2 | Checked 2026-09-05; source count 1. |
| `eu-digital-programme` | EU (DIGITAL) / Digg + Vinnova | eu | 3 | Checked 2026-09-04; EU/DIGITAL calls often change by work programme/call topic. |
| `vgr-digitaliseringscheck` | Västra Götalandsregionen (VGR) | regional | 1 | Checked 2026-09-05; keep watching VGR wording around regional scope and any Göteborg-area note. |
| `vgr-internationaliseringscheck` | Västra Götalandsregionen (VGR) | regional | 1 | Checked 2026-09-05; same VGR watch note. |
| `eruf-regionala-projekt` | Tillväxtverket (ERUF) | regional | 3 | Checked 2026-09-04; source count 1 and regional calls can open/close by programme area. |
| `fou-avdrag` | Skatteverket | tax | 1 | Checked 2026-09-04; tax rules should be rechecked when yearly guidance changes. |
| `almi-finansiering` | Almi Företagspartner | advisory | 1 | Checked 2026-09-04; advisory/loan product terms can change without call windows. |
| `edih-sverige` | EU (DIGITAL) / svenska EDIH-hubbar | advisory | 1 | Checked 2026-09-04; multi-source advisory row. |
| `horizon-europe` | EU (Horisont Europa) | eu | 3 | Checked 2026-09-05; generic Horizon row needs periodic programme/work-programme review. |

The practical source-review cadence should include all undated or broad programme rows above.

## Rollover and source-review priorities

| Priority | Rows | Recommended action | Data-change rule |
|---|---|---|---|
| P0 — urgent closing | `vinnova-test-demo-smf-2026`, `eurostars`, `interreg-oks` | Recheck official pages before any customer-facing recommendation because deadlines are within 7 days. | Do not change deadlines/amounts/rules without source evidence + Human approval. |
| P1 — September/October planning | `energimyndigheten-cetpartnership-2026`, `eic-accelerator`, `vinnova-innovativa-startups-2026` | Recheck before proposal planning starts; Startups opens 2026-10-12. | Same data protocol. |
| P2 — rolling source maintenance | VGR checks, ERUF, EU DIGITAL, EDIH, Horizon, Almi, FoU, Vinnova planning/advanced digitalisation | Establish a monthly or pre-customer-call review habit; broad/rolling pages can drift silently. | Same data protocol. |
| P3 — metadata improvement candidate | All rolling/no-window rows | Consider a future schema/docs task for `reviewCadence` or `nextSourceReviewOn`; no need to block current product. | New schema requires task + tests, not a silent data edit. |

## Findings that may become future tasks

These are observations only, not changes.

1. **Review cadence metadata.** The catalog has `checkedOn`, but no field for “next review due”.
   A future docs/schema task could add non-behavioural metadata such as `reviewCadence` or a
   generated report script. Do not add schema fields without validator/tests.
2. **Recurring-window semantics.** Some broad programmes are treated as rolling because exact
   topic/call windows are intentionally not modelled. That is acceptable for advisory rows, but
   high-value EU programmes may need more granular call-topic rows later.
3. **Imminent deadline playbook.** Three rows are inside 7 days. A future operational task could
   define how the Watcher/console should surface “verify source before advising” labels for very
   near deadlines.

## No-change statement

T-028 is report-only. It does not edit `data/grants/**`, engine logic, API behavior, tests,
package metadata or runtime data.
