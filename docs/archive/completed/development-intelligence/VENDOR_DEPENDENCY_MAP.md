# Vendor Dependency Map

Checked at: 2026-09-09
Current production dependency: **zero external vendors** (deliberate zero-runtime-dependency design). The map below covers vendors that are relevant once SalesOS host, AI, exposure, or live dispatch is adopted.

## Critical existing platform dependencies

| Vendor | Use case | Dependency today | Risk | Fallback | Status |
|---|---|---|---|---|---|
| GitHub (`GuyverX2/salesos-grants`) | source control, PRs, CI | YES | Branch protection not readable by integration (403); Actions jobs fail at launch (BL-014) | local git, manual merge, any Git host | ACCEPTED; need admin to fix CI |
| npm (`@types/node`, `typescript`) | dev tooling | dev-only | low | any package manager | ACCEPTED |
| Google Fonts | UI fonts | yes (browser fetch) | privacy/CSP; offline no | self-host fonts | VERIFY before CSP hardening |

## Candidate vendors by future need

### AI providers (not yet used)

| Vendor | Use case | API maturity | Docs | SDK quality | Rate limits | Pricing | Webhooks | Data portability | Residency | Security | SLA | Lock-in | Fallback |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Anthropic (Claude) | reasoning/drafting/tool use | high | high | high | moderate | high | limited model-specific | export via API | region options | high | standard | medium | GPT/Gemini, open-weight |
| OpenAI (GPT) | classification/extraction/chat | high | high | high | moderate | high | limited model-side | export via API | region options | high | standard | medium | Claude/Gemini, open-weight |
| Google (Gemini) | long context/vision cheap | high | high | high | moderate | medium-high | limited | export | high | high | standard | medium | Claude/GPT |
| Mistral / DeepSeek / Qwen / GLM | cheaper/self-host options | medium-high | medium-high | medium | varies | low-medium | limited | open weights | self-host | varies | varies | low | use abstraction |
| Cohere / Voyage / BGE | embeddings/rerank | high | high | high | varies | medium | limited | export | varies | high | standard | low | pgvector/self-host |

Rule: never hard-code a model in domain logic. Put calls behind `ModelPort` + MCP/lite gateway (LiteLLM/Portkey/Helicone style) so providers stay replaceable.

### Data / source vendors (future)

| Vendor | Use case | API maturity | Docs | SDK | Rate limits | Pricing | Webhooks | Portability | Residency | Security | SLA | Lock-in | Fallback |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EU Funding & Tenders Portal API | calls/projects/calls data | high (search/TED/CORDIS) | high | n/a official | unknown | free | no | open | EU | official | n/a | low | national pages, manually |
| GDP (gdphub.se) Swedish funder data API | award/org data | medium | medium | n/a | unknown | free | no | open | EU | official | n/a | low | official agency pages |
| Apify / EU portal scrapers | automated mirror | medium | high | high | credits | paid | no | export | unknown | medium | no | low | use portal API directly |
| Company registry vendors (Allabolag, Vainu, etc.) | company data | medium | high | high | per row | paid | no | export | EU | medium | varies | medium | official registries |
| CRM host (SalesOS host) | system of record | N/A until HD-014 | N/A | N/A | N/A | N/A | N/A | N/A | N/A | N/A | N/A | N/A | keep grants stateless |
| Email/notification (Resend, Postmark, SendGrid) | alerts | high | high | high | moderate | low-medium | yes | export | varies | high | standard | medium | SMTP/provider-agnostic |
| Calendar integrations (Google/Microsoft) | meeting/calendar sync | high | high | high | moderate | n/a | webhooks | export | varies | high | standard | medium | ICS-only |
| Cloud host (AWS/GCP/Azure) | sidecar deployment | high | high | high | n/a | moderate | yes | export | varies | high | standard | medium | any cloud |

## Assessment rules for any future vendor

1. Prefer standards/open APIs and MCP over vendor-specific tooling.
2. Keep secrets external (secret manager), never in repo/runtime JSON.
3. Budget for data portability and a documented fallback before adopting.
4. Verify price/limits/SLA/residency at the time of adoption; these change quickly.
5. Avoid a vendor that would become the system of record for customer data unless explicitly approved by HD-014.
