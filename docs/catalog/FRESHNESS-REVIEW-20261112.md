# Catalog freshness & rollover review sheet (2026-11-12)

> **Governance rule (`AGENTS.md` §3.4 & `HD-016`):** No catalog file under `data/grants/*.json`
> has been modified by this review. Per `HD-016` (2026-09-11), closed calls remain in the
> catalog with honest window metadata and fail closed as non-actionable (`T-038`) until the
> next round is officially published, primary-sourced, and Human-approved.

## Snapshot (`node lib/cli.js freshness`, evaluated 2026-11-12)

- **Catalog total:** 22 grants (`16` SE/EU in `data/grants/2026.json`, `1` DK in `dk-2026.json`, `3` NO in `no-2026.json`, `2` FI in `fi-2026.json`).
- **Flagged for review:** **6 of 22** (`1` `DEAD` one-off call, `5` `CLOSED` recurring calls, `0` older than 90 days since `checkedOn`).
- **Runtime safety (`T-038`):** None of the 6 closed grants is recommended as submittable or ranked ahead of open calls in `/v1/match`, `/v1/orchestrate`, `/v1/briefing`, or CLI output.

## Flagged rows requiring Human fact-review when next rounds publish

| Status | Grant ID (`file`) | Agency / Program | Recorded close | `checkedOn` | Primary URL | Recommended Human action |
|---|---|---|---|---|---|---|
| `DEAD` | `vinnova-test-demo-smf-2026` (`2026.json`) | Vinnova — Test och demo för SMF 2026 | `2026-09-08` | `2026-09-07` | https://www.vinnova.se/e/utlysning-2026-01600/test-och-demo-for-sma-och-medelstora-foretag-2026 | Single-round 2026 call (decisions announced 2026-11-03). Keep closed per `HD-016`, or replace/retire once Vinnova publishes a 2027 call. |
| `CLOSED` | `eurostars` (`2026.json`) | Vinnova / Eureka — Eurostars (Call 11) | `2026-09-10` | `2026-09-08` | https://www.vinnova.se/e/eurostars/ | Check Eureka / Vinnova for **Call 12** (spring 2027) dates and national cap rules; update `window` + `checkedOn` once published. |
| `CLOSED` | `interreg-oks` (`2026.json`) | Interreg Öresund-Kattegat-Skagerrak (2026:2) | `2026-09-11` | `2026-09-05` | https://interreg-oks.eu/ | Check Interreg ÖKS calendar for **2027:1** spring call window and thematic budget; update `window` + `checkedOn` once published. |
| `CLOSED` | `energimyndigheten-cetpartnership-2026` (`2026.json`) | Energimyndigheten — CETPartnership Joint Call 2026 | `2026-10-08` *(Step 1)* | `2026-09-07` | https://www.energimyndigheten.se/utlysningar/clean-energy-transition-partnership-utlysning-2026/ | Step-1 pre-proposal closed `2026-10-08` (Step 2 invite-only closes `2027-03-11`). Keep closed for new applicants until Joint Call 2027 opens. |
| `CLOSED` | `dk-innobooster-2026` (`dk-2026.json`) | Innovationsfonden (DK) — Innobooster (4. pulje 2026) | `2026-10-15` | `2026-09-07` | https://innovationsfonden.dk/da/p/innobooster/innobooster-4-pulje-2026 | Period 4 was the final 2026 pool. Check Innovationsfonden 2027 Innobooster guidelines, theme split, and pool dates before encoding 2027 row. |
| `CLOSED` | `eic-accelerator` (`2026.json`) | European Innovation Council — EIC Accelerator | `2026-11-04` | `2026-09-05` | https://eic.ec.europa.eu/eic-funding-opportunities/eic-accelerator_en | Final 2026 full-proposal cut-off passed `2026-11-04` (short proposals remain rolling). Verify official **EIC Work Programme 2027** cut-off dates and primary EU source URLs (note: two existing `sources[]` entries are secondary summaries and should be replaced with `eic.ec.europa.eu` / Funding & Tenders Portal URLs at rollover). |

## Next 90-day `checkedOn` horizon

All 22 rows were last verified between `2026-09-05` and `2026-09-08`, so the 90-day
`checkedOn` staleness threshold (`freshness --days 90`) begins firing on **2026-12-04**.
Scheduling a primary-source re-verification batch before `2026-12-04` will keep stale
count at `0` across all 16 open/rolling rows as well.
