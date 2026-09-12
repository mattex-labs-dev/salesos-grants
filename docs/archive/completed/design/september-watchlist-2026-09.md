# September watchlist — non-selected opportunities (T-027)

> **Status:** HISTORICAL (point-in-time research)
> Retained for context only. These are **not** active catalog rows; every item needs a fresh
> primary-source check and a new `HD-` decision before it can be encoded.

_Date checked: 2026-09-07_

_Scope: docs-only watchlist. No active grant rows, no `data/grants/**` changes._

## Summary

HD-013 approved only two opportunities for immediate catalog encoding:
`vinnova-test-demo-smf-2026` and `energimyndigheten-cetpartnership-2026`. The remaining
September leads are kept here as watch/research items. They are **not** active matchable grants.

Classification vocabulary:

- `do-not-add`: should not be encoded as an active catalog row in the current state.
- `watch`: keep the official source on a review list; do not encode until conditions change.
- `candidate-needs-HD`: may become a future catalog candidate, but only after a new Human
  decision with row-level facts and product-scope approval.

## Watchlist table

| Item | Official source rechecked | Current source facts | Classification | Why no active grant row now | Next trigger |
|---|---|---|---|---|---|
| LIFE `LIFE-2026-CET-INDUSTRY` | CINEA: `https://cinea.ec.europa.eu/funding-opportunities/calls-proposals/supporting-clean-energy-transition-european-industry-and-businesses-0_en` | Status open; reference `LIFE-2026-CET INDUSTRY`; publication/opening 2026-04-21; single-stage deadline 2026-09-16 17:00 CEST; LIFE 2026 has more than €600m across programme areas; topic page points to Funding & Tenders Portal and topic presentation/FAQ. | `watch` / `candidate-needs-HD` | Source confirms an open call, but the repo has not reviewed full topic text/eligibility, eligible cost model, consortium rules, SME fit or whether it belongs in this SME advisory catalog. HD-013 explicitly did not approve adding it as an active grant. | Recheck full Funding & Tenders topic text if the Human wants clean-energy advisory entries beyond the two approved T-021 rows; then open a new HD before any catalog encoding. |
| I3 Strand 1 `I3-2026-INV1` | EISMEA: `https://eismea.ec.europa.eu/funding-opportunities/calls-proposals/interregional-innovation-investments-strand-1-i3-2026-inv1_en` | Status open; publication/opening 2026-05-13; single-stage deadline 2026-11-12 17:00 CET; estimated 2026 budget €28.2m; interregional innovation investments, Smart Specialisation, quadruple-helix consortia; business investment cases start at minimum TRL 6; SMEs/enterprises should drive deployment/market uptake; FSTP max raised to €100k. | `watch` / `candidate-needs-HD` | It is not a direct SME grant in the same sense as current catalog rows; safe encoding needs consortium/region/S3/FSTP semantics that the current `CompanyProfile` does not model. HD-013 did not approve it. | Promote only if the product wants consortium/ecosystem advisory entries; require new HD for simplified eligibility, row type, amount representation and watchFor caveats. |
| I3 Strand 2a `I3-2026-INV2a` | EISMEA: `https://eismea.ec.europa.eu/funding-opportunities/calls-proposals/interregional-innovation-investments-strand-2a-i3-2026-inv2a_en` | Status open; publication/opening 2026-05-13; single-stage deadline 2026-11-12 17:00 CET; estimated 2026 budget €30.2m; focuses on less-developed and transition regions joining EU value chains; minimum TRL 6; enterprises/SMEs should have clear deployment and scale-up roles; support may include FSTP and/or advisory support, with FSTP max €100k. | `watch` / `candidate-needs-HD` | Similar to Strand 1 but even more region-development-specific; current engine lacks region-category/S3/quadruple-helix modelling. Encoding now would overstate fit for ordinary SMEs. | Same as I3 Strand 1; combine both I3 strands in one future HD if product scope says yes. |
| Klimatklivet 2026/2027 | Naturvårdsverket: `https://www.naturvardsverket.se/amnesomraden/klimatomstallningen/klimatklivet/klimatklivets-ansokningsomgangar/` | Page reviewed by the authority 2026-08-26; 2026 has six rounds, four targeted and two open. As of 2026-09-07, the open 2026 round 2 closed 2026-09-04; the remaining 2026 window shown is public charging infrastructure, 2026-10-19 08:00 to 2026-11-06 16:30. 2027 dates are preliminary. | `watch` | The generic open climate-investment round is closed; the remaining 2026 round is narrow public charging infrastructure. Product scope for non-digital climate CAPEX grants is not decided, and 2027 windows are preliminary. | Recheck when a new general/open round is official, or if the Human explicitly wants a charging-infrastructure advisory entry. |
| Innovation Fund IF25 Net-Zero Technologies | CINEA: `https://cinea.ec.europa.eu/funding-opportunities/calls-proposals/innovation-fund-2025-net-zero-technologies-call_en` | Status closed; publication/opening 2025-12-04; single-stage deadline 2026-04-23 17:00 CEST; total budget €2.9bn; page states the call is closed. | `do-not-add` | Closed call; encoding it as active would be wrong. Existing source may still be useful for historical context/self-check only. | None for active 2026 catalog. Use only as reference when IF26 final call text is published. |
| Innovation Fund IF26 planning | DG CLIMA event page: `https://climate.ec.europa.eu/citizens-stakeholders/events/innovation-fund-stakeholder-consultation-event-if26-calls-proposals-2026-06-19_en` | Event ended 2026-06-19; page describes a stakeholder consultation on upcoming 2026 Innovation Fund call design and links presentations for net-zero technologies, small-scale/SME-led projects and maritime. It is an event/consultation page, not a final call-for-proposals page. | `watch` | No final call page, deadline, budget split, topic rules or eligibility text is available in this source. Catalog encoding would be speculative. | Recheck official Innovation Fund calls page / CINEA call page when IF26 final calls are published. Open a new HD before encoding. |

## Future-HD rule

No item above is proposed for immediate catalog implementation. Before any item is promoted
from `watch` / `candidate-needs-HD` into `data/grants/**`, agents must open a new `HD-` entry
with:

1. official source URL(s) and checked date;
2. exact deadline/window and timezone;
3. amount/budget/funding-rate treatment;
4. simplified eligibility encoding and all unmodelled caveats;
5. product-scope justification for why it belongs in the SME grants catalog;
6. explicit Human approval for the catalog row ID(s).

Recommended default: do not encode any of these entries now. Keep the watchlist and revisit
only when a final source or Human product-scope decision changes.

## Verification notes

- Official sources were rechecked via `fetch_page` on 2026-09-07.
- This is a report-only deliverable.
- No `data/grants/**`, engine, API, test or package files are changed by T-027.
