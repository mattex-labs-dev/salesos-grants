# Cross-Repo Dependency Graph

Checked at: 2026-09-09
Scope: only one Git repo is accessible (`salesos-grants`). The "SalesOS host/CRM" node is expected but unconfirmed; treat it as UNKNOWN until HD-014 is answered.

## Relations

| From | To | Type | Evidence | Risk / comment |
|---|---|---|---|---|
| salesos-grants | SalesOS host/CRM (expected) | CODE / API / DATA | README library mode and `docs/design/salesos-host-contract.v1.md` define in-process import + `/v1/*` sidecar + `CompanyProfile` mapping | NOT LIVE; HD-014 OPEN. No host repo or endpoint reachable. |
| salesos-grants | EU Funding & Tenders Portal | DATA | catalog `sources[]` contain EC/EU pages; `docs/design/september-watchlist-2026-09.md` references CINEA calls | Manual, read-only source-of-truth; no live API integration. |
| salesos-grants | Nordic funding authorities (Vinnova, Tillväxtverket, VGR, Energimyndigheten, Forskningsrådet, Innovasjon Norge, Business Finland, Innovationsfonden) | DATA | `data/grants/*.json` sources and `docs/design/d11-sources-*.md` | Manual human-verified research; no scraping or automation. |
| salesos-grants | static browser assets | ASSET | `web/assets/*` (logo, hero, MP3) are tracked | Not published via npm (HD-002). |
| salesos-grants | GitHub Actions | CI | `.github/workflows/ci.yml` | Broken at job launch (BL-014). |
| salesos-grants | npm registry | CODE (dev deps) | `@types/node`, `typescript` | Zero runtime deps; only devDependencies. |
| salesos-grants | AI providers / MCP | AGENT | none yet | No AI runtime; T-017/T-018 blocked. |

## Existing intra-repo dependency layers (for reuse clarity)

```
src/types.ts
  └─ src/catalog.ts
        └─ src/engine/{match,deadlines,geo,reminders,ics,strategy,briefing,checklist,aid,dispatch,completeness,outcomes}.ts
              └─ src/application/draft.ts
                    └─ src/agents.ts
                          └─ src/api/server.ts ← src/cli.ts ← src/index.ts
src/persist.ts (shared by server/agents)
web/ (consumes /v1, has its own i18n map; no build)
```

Import graph has **no circular dependencies** (verified in prior audit #2 and re-confirmed by the clean build).

## Forbidden / risky dependencies to avoid

- **Direct database access across domains**: none exists; must not be introduced. SalesOS should be system of record (HD-014 recommended).
- **Shared ORM models across bounded contexts**: none; the `CompanyProfile` type is the one deliberate cross-boundary DTO.
- **Secret sharing**: none; API key is optional and environment-injected (`SALESOS_GRANTS_API_KEY`).
- **Hidden filesystem dependency**: `data/runtime/state.json` is local/demo only, gitignored; must not become a second system of record.
- **Browser-to-localhost service calls**: explicitly rejected in host contract; browser must use SalesOS/proxy relative routes.
- **Public unauthenticated grants API**: rejected in host contract (HD-007).

## Recommended integration contract when HD-014 is answered

1. Prefer **API / events / external IDs**, not shared DB.
2. Use `CompanyProfile` as a DTO with unknowns preserved.
3. Use a small port interface (`SalesOSGrantEnginePort`) and/or `/v1/*` sidecar.
4. Keep only derived snapshots in SalesOS; grants module remains stateless from host perspective.
5. Define idempotency keys, retry policy, audit trail and secret injection before live dispatch.
