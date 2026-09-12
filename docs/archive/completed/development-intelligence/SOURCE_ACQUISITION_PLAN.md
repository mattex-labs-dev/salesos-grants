# Source Acquisition Plan

Checked at: 2026-09-09
Principle: acquire only what is needed and only after the owning decision is made. Do not mass-copy competitor/source websites.

## High priority — decision/integration sources

| Source | Reason | Canonical location | Target | Size | License | Sensitivity | Verification | Priority |
|---|---|---|---|---|---|---|---|---|
| SalesOS host/CRM contract answer (HD-014) | Unblocks T-014/T-032/T-018; defines sys-of-record | Human decision in `HUMAN-DECISIONS.md` | `docs/design/salesos-host-contract.v1.md` AC table | small | internal | high | Human answer only | P1 |
| Branch protection/required-check status | Unblocks safe GitHub merge signal | GitHub repo settings | `BLOCKERS.md` BL-003/BL-014 | n/a | n/a | medium | Human/admin confirms; `gh api` currently 403 | P1 |
| `.env.example` | Documents production env surface | repo | new `docs/design` / `package.json`-adjacent note | small | MIT | medium (no secrets) | generated from `process.env` read list | P2 |
| Auth/tenant/permission model spec | Needed for any multi-tenant exposure | decision pack | `docs/design/` | small | internal | high | Arena proposal + Human approval | P1 |

## Medium priority — reuse/technology sources

| Source | Reason | Canonical location | Target | Size | License | Sensitivity | Verification | Priority |
|---|---|---|---|---|---|---|---|---|
| OpenAPI + JSON Schema contract | Public-facing contract before broad adoption | generated from current routes/types | maybe `docs/openapi.yaml` / `schema/` | small | MIT | low | generated + tests | P2 |
| OpenFeature spec and SDK | Feature-flag standard if flags become needed | https://openfeature.dev/ | docs note, no code import yet | small | Apache-2.0 | low | T1/T2 source | P3 |
| SpiceDB / Oso / Casbin / Ory evaluation note | Authorization option once tenants exist | official docs | docs note | small | Apache-2.0 | low | T1/T2 source + proof-of-concept | P3 |
| MCP SDK + server pattern | Future AI tool exposure | https://modelcontextprotocol.io/ | docs note + possible `src/agent/mcp/` | small | MIT | low | T1/T2 + small prototype | P2 |
| OpenAI/Anthropic/Google/Gemini model IDs + eval harness | T-017/T-018 once product scope approved | official docs | docs + `benchmarks/` fixtures | small | vendor terms | medium (data) | Human scope + own evals | P3 |
| EU Funding & Tenders API + GDP API | Opportunity/project data automation (future) | official portals | `docs/design/` notes | metadata only | EU open/terms | low | T1 source + Terms review | P3 |

## Low priority — external research / intel sources

| Source | Reason | Canonical location | Target | Size | License | Sensitivity | Verification | Priority |
|---|---|---|---|---|---|---|---|---|
| Competitor changelogs/pricing (GRNTS, Subsdy, GrantHive, GrantFinder, Instrumentl, OpenGrants, Attio, HubSpot, Clay, Agentforce) | Capability/pain-point evidence | vendor sites, public product pages | `COMPETITOR_CAPABILITY_MATRIX.md`/pain points | low | n/a | low | T3/T4; not technical truth | P2 |
| Reddit/G2/Capterra public reviews | Pain-point frequency evidence | public reviews | pain-point register | low | n/a | low | T4; corroborate | P3 |
| OSS licenses/maintenance checks | Before import | project repos / npm | `EXTERNAL_TECHNOLOGY_MAP.md` | small | per project | low | T2 repo metadata + release dates | P3 |

## Do NOT acquire now

- Scraped/mirrored competitor site content.
- Large PDF copies of every funding source; keep URL + quote + `checkedOn` only.
- Full output of EU/national APIs until a data-contract task is approved.
- Any real customer PII; synthetic fixtures only (HD-001).
