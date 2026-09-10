# Development Watchlist

Checked at: 2026-09-09
No automation is created. This is a manual watchlist. Refresh before any decision; sources below are T1/T2 where official.

## Competitor releases / products

| Item | Watch reason | Where | Current status | Next trigger |
|---|---|---|---|---|
| GRNTS | grant finder + automated applications; Dutch flagship | grnts.app | shipped finder/Match + SLIM/WBSO/Innovatiemakelaar | new market/copy, pricing |
| Subsdy | EU AI grant agent, partner search | subsdy.com | AI Grant Agent online | agent capabilities, partner search, pricing |
| GrantHive | AI matching + expert marketplace | granthive.eu | matching + experts | expert marketplace model |
| GetGrant | daily grant DB, AI profile matching | getgrant.eu | active | breadth, Ukraine/CEE |
| GrantsFinder | EU startup grants AI match | grantsfinder.eu | free start; AI match | pricing/semantic search |
| Bidragskollen | SE curated grant catalogue | bidragskollen.app | live | SE/Nordic data depth |
| Finnova | SE AI matching across funders | finnova.se | live | SE funder coverage |
| Instrumentl / OpenGrants | nonprofit grant management benchmark | instrumentl.com / opengrants.io | live | AI drafting, CRM integrations |
| Attio | modern CRM + AI workflows | attio.com | Workflows + AI Assistant | AI agent/autonomy, permission model |
| HubSpot | CRM automation baseline | hubspot.com | Breeze AI, Agentforce ecosystem | AI pricing/feature gating |
| Clay | AI enrichment/workflow | clay.com | AI-heavy | agentic GTM workflows |
| Salesforce Agentforce | autonomous agents, trust layer | salesforce.com/agentforce | expanding | agent governance/permissions |

## AI model releases

| Item | Watch reason | Where | Current status | Next trigger |
|---|---|---|---|---|
| Anthropic Claude (Opus/Sonnet) | reasoning/drafting/tool use | official docs | frontier moving fast | new model/price; adopt via abstraction only |
| OpenAI GPT | classification/extraction, structured output | official docs | fast | new model/price; structured output changes |
| Google Gemini | long context, vision, cheap | official docs | strong | context window/price |
| Open-weight models (Qwen, GLM, Kimi, DeepSeek, Mistral, MiniMax) | self-host/eval options | official repos | active | licenses change frequently; verify before use |
| Embeddings/rerank (Cohere, Voyage, BGE) | semantic matching | official docs | active | quality/price |
| MCP | AI tool boundary standard | modelcontextprotocol.io | Linux Foundation AAIF; enterprise auth work | security/enterprise features |

## Critical OSS releases / advisories

| Item | Why | Where | Status | Next trigger |
|---|---|---|---|---|
| MCP SDK | tool boundary | official repo | active | breaking spec changes |
| OpenFeature | flags standard | official site | active | SDK/API changes |
| SpiceDB/Oso/Casbin/Ory | authorization evaluation | official repos | active | license/security changes |
| Temporal/Inngest/Trigger/Hatchet | durable workflow evaluation | official | active | license/security; adopt only with real need |
| json-rules-engine | possible external rules engine reference | github | active | no current need; watch license/security |
| Typesense | license review before any import | github | active | GPL-3 review if considered |
| any npm devDependency | supply-chain advisories | npm audit | typescript/@types node current | run `npm audit` before releases |

## API / data-source changes

| Item | Why | Where | Status | Next trigger |
|---|---|---|---|---|
| EU Funding & Tenders Portal API | open calls/projects | official support page | API exists; anonymous reads | schema/endpoint changes |
| GDP shared Swedish funder data APIs | Vinnova/Formas/Forte/VR | gdphub.se | exists | data-model changes |
| National Nordic funding pages | catalog facts | official agency pages | each row has `checkedOn` | deadline/amount/eligibility changes; Human re-check before encoding |
| Vinnova / Tillväxtverket / VGR / Energimyndigheten | SE catalog | official | 2026 rows | new calls/windows |
| Forskningsrådet / Innovasjon Norge / Skatteetaten | NO catalog | official | rolling | policy changes |
| Business Finland | FI catalog | official | continuous | grant matrix changes |

## Pricing changes

| Item | Why | Where | Next trigger |
|---|---|---|---|
| AI model pricing | T-017/T-018 cost | provider pricing pages | before AI feature launch |
| Grant SaaS competitor pricing | product positioning | competitor pricing pages | quarterly |
| Search/vector/DB hosting | scaling decision | provider pricing | before catalog >= 100s |
| Cloud host pricing | sidecar deployment | cloud pricing | before deployment |

## Standards

| Item | Why | Where | Status |
|---|---|---|---|
| OIDC/OAuth 2.1 | identity/API auth | oauth.net/oidc | adopt when identity is introduced |
| SCIM 2.0 | enterprise directory | RFC 7643 | adopt when multi-tenant |
| WebAuthn/Passkeys | MFA | W3C | adopt when auth introduced |
| CloudEvents | event envelope | cloudevents.io | adopt when events introduced |
| MCP | agent tool boundary | modelcontextprotocol.io | adopt with AI |
| OpenTelemetry | observability | opentelemetry.io | adopt before production |
| WCAG 2.2 | a11y | w3.org | before public console |
| OWASP ASVS | security benchmark | owasp.org | before production exposure |
| CSP | browser security | W3C | before public console |
