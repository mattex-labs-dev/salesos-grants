# Development Intelligence Backlog

Checked at: 2026-09-09
Each row ends in **action / decision / watch / ignore**. No research was left as a bare dump.

| Opportunity | Evidence/source | Value | Differentiation | Reuse | Effort | Priority | Resolution |
|---|---|---|---|---|---|---|---|
| Commit to SalesOS host/CRM contract (HD-014) | README, host-contract v1, HUMAN-DECISIONS | High (unblocks T-014/T-032/T-018) | High | existing proposal | 1 (human answer) | P1 | **Action**: ask Human to answer HD-014 rows 1–10; then narrow adapter task |
| Fix GitHub CI signal (BL-014/BL-003) | all recent runs fail with `steps: []`; local tests green | High (trust) | Low | existing workflow | admin-dependent | P1 | **Action**: delegate to Human/admin; do not treat as code stop |
| Add `.env.example` and deployment/infra doc | no `.env*`; hardcoded env reads in `src` | High before prod | Low | existing | 1 | P2 | **Action**: create non-secret template from `process.env` list |
| Add OpenAPI / JSON Schema artifact | `/v1/*` has no machine contract | Medium-high | Low | types + validator | 2 | P2 | **Action**: generate OpenAPI from routes/types; keep validator as source |
| Publish rule-evidence UI per match | engine already returns `ruleOutcomes`, `followUpQuestions`, `sources`, `checkedOn` | High (trust) | High | high | 2 | P2 | **Action**: surface on match/console; improve customer trust |
| Add guided company profile intake | competitors GRNTS/GrantsFinder use 2-minute intake | High | Medium | existing `CompanyProfile` | 3 | P2 | **Action**: build form wizard that converts gaps to follow-up questions |
| Surface followUpQuestions as CRM tasks (post-HD-014) | host-contract output mapping | High | Medium | existing follow-up data | 3 | P3 | **Watch/action**: after HD-014 |
| Add command palette + keyboard a11y | Attio/HubSpot modern UX expectation; no a11y tests | Medium | Medium | vanilla SPA | 3 | P3 | **Action**: prefer small vanilla implementation first |
| Add AI autofill behind abstraction + eval harness | T-017 blocked; competitors have AI | High | High if provenance kept | new | 4 | P3 | **Action/decision**: require product scope; build evals first |
| Adopt MCP tool surface | MCP now industry standard | Medium-high | Medium | new | 2 | P2 | **Action**: when AI/T-017 starts, expose grants catalog/match as MCP tools |
| Add tenant auth/permissions before public exposure | shared-key only | High | Low | OSS candidates | 3 | P2 | **Action**: design authz per HD-014; use standard (OIDC/OAuth/SCIM) |
| Build Nordic grant-source freshness automation | `checkedOn`; EU/gov APIs exist | Medium-high | Medium | manual protocol | 4 | P3 | **Watch**: keep Human fact gate; API as advisory |
| Track application outcomes / scoring calibration | `learnWeights`; no real outcomes | Medium | Medium | existing | 3 | P3 | **Ignore/decision**: blocked by T-014/HD-014; do not calibrate without data |
| Expand catalog to more Nordic/EU countries | current 22 rows; competitors wider | High | High | proven workflow | variable | P3 | **Decision**: grow only via new HD + human fact review; protect provenance |
| Desktop/PWA/design-system migration | not current priority | Low | Low | none | high | P4 | **Ignore** until product/scaling justifies |
| Competitor tracking cadence | public pages; pricing changes often | Medium | Medium | none | 1 | P2 | **Watch**: maintain watchlist monthly; verify before decisions |
| Security review per OWASP ASVS before prod | sidecar is internal-only | High | Low | standards | 2 | P1 | **Action**: run ASVS review before any public exposure |
