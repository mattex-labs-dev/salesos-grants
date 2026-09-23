# Differentiation Register

Checked at: 2026-09-09
Strict rule: not unique just because we built it.

## TABLE_STAKES (market expectation; must exist or be planned)

| Capability | Status | Why it is table stakes |
|---|---|---|
| Grant discovery/search | PARTIAL (22 rows, simple search) | Every competitor has a searchable catalog. |
| Company/profile intake | PARTIAL (manual JSON/API) | Competitors (GRNTS, GrantsFinder, Subsdy) use guided intake. |
| Match/eligibility | HIGH | Core category feature. |
| Application deadline alerts | PARTIAL (reminders/ICS) | Expected by any grant tool. |
| Bilingual SV/EN | HIGH | Nordic/Swedish market expectation. |
| Basic audit/provenance | HIGH partial | Most competitors at least cite official links. |
| Autofill/summaries | NONE | New AI-native entrants have it; becomes expected. |
| Task/pipeline management | PARTIAL | Grant management platforms have it. |
| Secure API + auth | PARTIAL | Enterprise/integration expectation. |

## BETTER_THAN_MARKET (clear edge, but can be copied)

| Capability | Our current | Market baseline | Our edge | Copyable? |
|---|---|---|---|---|
| Fail-closed unknown semantics | `unknown` → `needs-review`, no silent accept | Many tools binary eligible/not | Clear, honest advisor posture | Yes, easy to copy |
| Per-rule bilingual explanations | full rule outcomes, `unknownSoftRules`, recommendation per language | opaque AI "fit score" | Explainability | Yes, moderate |
| Strict currency/no-FX matching | `SEK|EUR|DKK|NOK` fail-closed | implicit conversion in many tools | Compliance accuracy | Yes, moderate |
| `sources[]` + `checkedOn` per row | strong | some cite links; few track checked date | Trust/freshness | Yes, easy |
| Deterministic 7-role console | yes | chat/AI agents | Auditable, no hallucination | Yes |
| Deadline + ICS precise dates | yes | often rounded | Calendar accuracy | Yes |

## UNIQUE / HARD_TO_COPY (durable differentiation candidate)

| Capability | Evidence | Why hard to copy | Decision |
|---|---|---|---|
| Human-verified, source-sited Nordic/EU grant catalog with `checkedOn`, per-rule eligibility and bilingual `watchFor` caveats | `data/grants/*.json` (22 rows), all with `sources[]`/`checkedOn`; HD-012/HD-015 documented research and Human fact gates | Requires sustained legal/factual editorial work, Human fact approval pipeline, provenance discipline | PROTECT + grow country-by-country; this is the moat |
| Domain model that captures "unknown / unmodellable" facts honestly | `unknownSoftRules`, `needs-review`, rule-level unknowns, `watchFor` prose capture true legal nuance | Requires domain understanding and humility; competitors optimizing for "match confidence" typically hide it | DIFFERENTIATOR — surface in UX copy, not just engine |
| Deterministic, timezone/currency-safe, zero-dependency rules engine | `src/engine/{match,deadlines,timezones}.ts`; 141 tests × 3 TZ | Hard to maintain many-country legal rules correctly; our code makes it auditable | PROTECT; consider extracting to shared package only when a second consumer exists |
| Evidence-carrying advisory artifacts (strategy, briefing, checklist, draft) | `src/engine/{strategy,briefing,checklist}.ts`, `src/application/draft.ts` | Adds real advisor value; can be copied but requires good content | FAST_FOLLOW improvement: make every match result render its evidence |
| Trust-first product stance (no LLM over grant facts by default) | no AI provider; facts are Human-approved | Cultural/process differentiator; easy to lose by adding ungoverned AI | KEEP — do not ship unverified AI facts; add AI only for drafting/research with human gate |

## What is NOT differentiation

- having an API (table stakes)
- having a REST endpoint (table stakes)
- having a "dashboard" without evidence (table stakes)
- "AI matching" label without provenance (commodity and risky)
- generic grant search breadth (covered by competitors)
- selling "agents" that are deterministic functions (should not be marketed as autonomous AI)
