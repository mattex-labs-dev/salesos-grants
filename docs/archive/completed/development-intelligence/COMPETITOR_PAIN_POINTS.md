# Competitor Pain-Points Register

Checked at: 2026-09-09
Evidence basis: public product pages, published comparisons and community/review excerpts (T4 where not primary). Frequency/severity are estimates unless a primary source is named. Re-verify before pricing/roadmap decisions.

```yaml
pain_point:
  observed_in: [GRNTS, Subsdy, GrantHive, GetGrant, GrantsFinder]
  evidence: "Grant-discovery products typically require a profile/intake and then present a ranked list; several also push paid experts or leave application drafting partially manual. Frequency in product copy: recurring."
  frequency: HIGH
  severity: MEDIUM
  SalesOS_opportunity: "Combine a low-friction 2-minute profile intake with deterministic eligibility + human-verified source evidence (no opaque AI answer)."
  differentiation_value: HIGH
  likely_effort: MEDIUM
```
```yaml
pain_point:
  observed_in: [Subsdy, GetGrant, GrantsFinder]
  evidence: "AI 'match score' is a black box in most competitors; no per-rule source citation is shown for why a grant is eligible."
  frequency: HIGH
  severity: HIGH
  SalesOS_opportunity: "Surface every hard/soft rule, unknown rule, follow-up question and source URL. Explain in SV/EN."
  differentiation_value: HIGH
  likely_effort: LOW (already implemented in engine; needs UI exposure)
```
```yaml
pain_point:
  observed_in: [Attio]
  evidence: "Public reviews (via coffee.ai, G2/Capterra) note steep manual data-model burden, missing formula fields, sequence enrollment limits, high automation credit consumption, and no autonomous workflow execution as of 2026."
  frequency: MEDIUM-HIGH
  severity: HIGH for adoption of blank-canvas CRM
  SalesOS_opportunity: "Offer opinionated, domain-specific workflow for grants instead of an empty data model; automate follow-up task creation."
  differentiation_value: HIGH
  likely_effort: MEDIUM
```
```yaml
pain_point:
  observed_in: [HubSpot]
  evidence: "Public comparisons and reviews repeatedly cite pricing, complexity, support and feature-gating as complaints; implementation time 4–12 weeks vs Attio 1–4 weeks."
  frequency: HIGH
  severity: MEDIUM
  SalesOS_opportunity: "Be the focused 'grants + company context' tool that is fast to set up (days, not weeks) and transparent about pricing."
  differentiation_value: HIGH
  likely_effort: LOW-MEDIUM (product/pricing decision)
```
```yaml
pain_point:
  observed_in: [GRNTS, Subsdy, GetGrant]
  evidence: "Most grant platforms are either EU-wide breadth without deep local compliance, or local curated but not automated; few combine deep Nordic facts + automation + bilingual SV/EN."
  frequency: MEDIUM
  severity: MEDIUM
  SalesOS_opportunity: "Own the Nordic/Swedish depth (SE/DK/NO/FI) with verified `checkedOn` and source evidence; expand country-by-country."
  differentiation_value: HIGH
  likely_effort: MEDIUM
```
```yaml
pain_point:
  observed_in: [GrantHive]
  evidence: "Matches innovators with grants and then pushes to 'experienced funding experts' / consultants; implies human-broker lock-in and cost."
  frequency: MEDIUM
  severity: MEDIUM
  SalesOS_opportunity: "Be a self-serve advisor that produces a strategy, checklist and draft, not just a lead-broker."
  differentiation_value: MEDIUM
  likely_effort: LOW (existing strategy/draft agent)
```
```yaml
pain_point:
  observed_in: [Bidragskollen, Finnova]
  evidence: "Local Swedish catalog/research products generally list grants and some match, but rarely produce audited per-rule eligibility or bilingual draft/application artifacts with expiry discipline."
  frequency: HIGH
  severity: MEDIUM
  SalesOS_opportunity: "Deliver closed-loop: intake → match with rule evidence → draft/strategy → deadline reminders → application pipeline."
  differentiation_value: HIGH
  likely_effort: LOW (existing engine + pipeline + reminders)
```
```yaml
pain_point:
  observed_in: [OpenGrants, Instrumentl]
  evidence: "Best-in-class grant platforms are nonprofit-oriented and expensive; pricing is high or quote-only; coverage skews U.S. nonprofits."
  frequency: MEDIUM-HIGH
  severity: MEDIUM
  SalesOS_opportunity: "Target Nordic SMBs with SME-relevant calls and transparent cadence; avoid nonprofit/foundation-heavy pricing."
  differentiation_value: MEDIUM
  likely_effort: LOW
```
```yaml
pain_point:
  observed_in: [Salesforce Agentforce, Attio/Clay]
  evidence: "Agentic CRM capability is still emerging; users report 'no true AI-first CRM yet, just CRMs + AI on top'; agent permissioning/auditability is still a concern."
  frequency: MEDIUM
  severity: MEDIUM
  SalesOS_opportunity: "Lead on auditable, deterministic agents + explicit AI boundary; publish permission/audit model when agents ship."
  differentiation_value: HIGH
  likely_effort: MEDIUM
```
```yaml
pain_point:
  observed_in: [all]
  evidence: "Universal pain: grant deadlines/facts change and users cannot trust stale data; many platforms summarize without date/version."
  frequency: HIGH
  severity: HIGH
  SalesOS_opportunity: "Ship `sources[]` + `checkedOn` + urgency + watch-list freshness as first-class product signals (already largely built)."
  differentiation_value: HIGH
  likely_effort: LOW
```
