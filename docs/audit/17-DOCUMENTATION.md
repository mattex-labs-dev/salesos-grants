# 17 — Documentation audit

## Status per dokumentationsområde

| Område | Status | Evidens/kommentar |
|---|---|---|
| README setup/CLI | CURRENT i huvudsak | npm/build/test/CLI stämde lokalt |
| README architecture/data model links | CURRENT | relativa markdownlänkar kontrollerades: 0 trasiga |
| Architecture/data model | CURRENT i huvudsak | stämmer med engine/catalog/state implementation |
| Deployment runbook | PARTIAL | bra config/checklista, men infra är inte implementerad eller körd |
| API reference | INCOMPLETE | flera routes saknas, ingen OpenAPI — se API-002 |
| Env documentation | PARTIAL | README/runbook listar mycket, ingen `.env.example`/start-time validator |
| Developer onboarding | CURRENT i huvudsak | README, AGENTS, VS Code, local CI runbook |
| Runbooks | PARTIAL | public host runbook finns, ingen backup/restore/incident/alert runbook |
| Status/task registers | PARTIAL / STALE | BL-018 remote-branch claim är inte längre verifierbar — DOC-001 |
| Historical archive | CURRENT som archive | dokumentationsindex varnar för historiskt material |

## DOC-001 — LOW — Aktiv blockertext beskriver branches som inte längre finns på origin

- **File/line:** `BLOCKERS.md:3-12,21,47` säger att `arena/01a0a9fb-salesos-grants` och `task/T-050-opencode-go-client` är aktiva remote branches/blocker.
- **Evidence:** `git ls-remote --heads origin` 2026-09-21 returnerade endast `refs/heads/main`. Lokal checkout är shallow, men remote head-listan är direkt verifiering av nuvarande refs.
- **Impact:** felaktig merge-/prioriteringsinformation och onödig blockerstatus.
- **Risk / effort:** LOW / LOW.
- **Confidence:** HIGH.
- **Action:** markera BL-018 resolved/archived eller förklara att den är historisk efter branch deletion; ändra inte utan ownerbeslut om blockerregister har governance-regel.

## DOC-002 — INFO — API-kontrakt saknar maskinläsbar källa

- **Evidence:** routes är handskrivna i `src/api/server.ts`; ingen OpenAPI/Swagger/schema-fil hittades. README-tabell är redan ofullständig.
- **Impact:** docs drift är sannolik vid nästa routeändring.
- **Action:** Phase 2: explicit API schema som testas/genererar docs.

## Licens

- Repository: MIT (`LICENSE`).
- Installerade dependency licenses vid audit: TypeScript Apache-2.0; `@types/node`/`undici-types` MIT.
- Ingen uppenbar licenskonflikt observerades.
- Tredjeparts-/assetprovenance för media är inte dokumenterad (SEC-005).
