# Competitor Capability Matrix

Checked at: 2026-09-09 (source dates in notes; re-check before any product decision)
Representative competitors: **GRNTS**, **Subsdy**, **GrantHive**, **GetGrant**, **GrantsFinder** (grant/ funding), **Bidragskollen** / **Finnova** (SE/Nordic), **Instrumentl** / **OpenGrants** (grant management), **Attio** / **HubSpot** / **Clay** / **Salesforce Agentforce** (CRM/UX/agent reference).

| Capability | OUR CURRENT | COMPETITOR | MARKET EXPECTATION | OUR GAP | OUR OPPORTUNITY |
|---|---|---|---|---|---|
| Onboarding | Manual CLI/console; synthetic example profiles | GRNTS: 2-minute intake; GrantsFinder: profile-based match | Low-friction profile intake, quick value | No guided intake flow | Build a "2-minute company snapshot" wizard → match results |
| Navigation | Small hash-router console | Modern SPA sidebars/command palettes (Attio/HubSpot) | Fast keyboard, searchable | No command palette; click-only cards/rows | Add command palette + keyboard a11y |
| CRM | No CRM; module only | Attio/HubSpot/Agentforce have full CRM | CRM is the workspace | No company/deal object or CRM view | Integrate as a SalesOS module once HD-014 answered |
| Pipeline | Local `ApplicationRecord` pipeline | Instrumentl/OpenGrants track deadlines, tasks, outcomes | Track applications + follow-ups | No tasks/notifications integration; no outcome calibration | Surface `followUpQuestions` as CRM tasks |
| Search | URL `?q=` + simple filter | Subsdy/GetGrant have full-text/semantic search | Search across whole catalog | Keyword-only, 22 rows | Add observed-fit/draft/eligibility indexes as catalog grows |
| Command palette | none | Attio/HubSpot, many modern tools | Present | none | Build on existing SPA |
| AI | none (deterministic agents only) | Subsdy AI Grant Agent; GrantsFinder AI match; OpenGrants AI writer | AI matching/drafting is now common | No AI | Add model behind abstraction; provenance + human review |
| Contextual AI | none | GrantHive/Subsdy "match to project profile" | AI understands the company | none | Introduce when product scope decided |
| Proactive AI | none | Agentforce, Clay, HubSpot Breeze proactive agents | Agents suggest next action/stage | none | Deadline/watch + next-best-action is high-value |
| Workflow automation | local webhook preview, manual commands | HubSpot automation; Attio Workflows; n8n/Clay | Automations for routine steps | No live workflow | Add host/SalesOS task automation |
| Agents | 7 deterministic roles | Subsdy AI agent; Agentforce agents | Agentic assistance is expected | Static roles not AI agents | Expose as MCP tools + deterministic advisor |
| Email | none | Clay/HubSpot, grant platforms send alerts | Notifications | none | Deadline alerts + follow-up email |
| Calendar | ICS export | Instrumentl integrates calendars | Deadline-synced | Manual | Already good; surface as product feature |
| Meetings | none | HubSpot/Clay meeting touches | Meeting-prep/assistant | none | Not a priority now |
| Quotes | none | CRM quote/object patterns | Quotes only in CRM context | none | N/A until SalesOS host |
| Analytics | strategy/report markdown only | Instrumentl/OpenGrants reporting, HubSpot analytics | Dashboards/outcomes | No outcome data | Track application outcomes (needs T-014/HD-014) |
| Mobile | responsive web only | Many are responsive web + apps | functional mobile | No PWA/offline | PWA staging possible |
| Desktop | none | Agentforce/Attio web-first; some desktop | n/a | none | Not a priority |
| Integrations | none (git dependency only) | HubSpot 2,000+ apps; Instrumentl CRM integrations | Integrate with email/CRM/calendar | no host adapter | Adapter contract per HD-014 |
| Permissions | optional shared API key | HubSpot/Attio/Salesforce role-based | Role/team permissions | No tenant/RBAC | Add standards-based authz before multi-tenant |
| Admin | minimal; no settings UI | mature admin consoles | Configuration | none | Add host connection/settings |
| Pricing | unknown/internal | GRNTS/Subsdy/GetGrant freemium→SaaS; GrantStation subscription | Transparent plans | No public pricing | Product-define later |
| Marketplace | none | HubSpot/App marketplace; GrantHive expert marketplace | Extensibility | none | Future; not now |
| API | `/v1/*` versioned, no OpenAPI/schema | OpenGrants API; Portal APIs; HubSpot API | Machine-readable, secure | No OpenAPI/schema/authz | Add OpenAPI + authz before public |
| Nordic/EU coverage | SE/DK/NO/FI (22 rows) | GetGrant/Subsdy broader EU; Bidragskollen SE | Country-specific accuracy | Only 4 countries | Deep Nordic accuracy is our differentiator |
| Fact provenance | `sources[]` + `checkedOn`, no inferred facts | Many competitors summarize without citation | Trust/verifiability | No public evidence on match results | Surface per-rule source evidence in UI (high trust) |
| Fail-closed unknown | strict unknown → needs-review | Many tools assume binary eligible | Conservative advice | Market rarely shows this | Differentiator: "we tell you what we don't know" |
| Multilingual SV/EN | yes | mostly English; some local | Local-language | only 2 langs | Stay SV/EN first; add languages when scoped |
