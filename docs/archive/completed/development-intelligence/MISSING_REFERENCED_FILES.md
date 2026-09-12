# Missing Referenced Files

Checked at: 2026-09-09
Scope: references found in the repository or in this audit that do not have a verified canonical local artifact.

| Reference location | Expected file/source | Purpose | Required? | Canonical source | Status |
|---|---|---|---|---|---|
| `README.md` / `docs/design/salesos-host-contract.v1.md` | SalesOS host/CRM repository or service endpoint | Live integration, system of record, CRM mapping | YES (for T-014/T-032) | Human answers HD-014; no repo/endpoint configured | MISSING |
| `docs/design/salesos-host-contract.v1.md` | `.env.example` / deployment config example | Document required runtime env vars and secret injection | YES (before production) | `package.json` + `src/api/server.ts` | MISSING — no `.env*` in repo |
| `docs/design/salesos-host-contract.v1.md` | OpenAPI / JSON Schema artifact | Machine-readable API contract | YES (before public API) | none | MISSING |
| `docs/design/salesos-host-contract.v1.md` | Auth/permission/tenant model | Per-tenant/per-object authorization | YES (before multi-tenant) | none | MISSING |
| `docs/design/salesos-host-contract.v1.md` | Retry/idempotency/audit contract | Safe live webhook dispatch | YES (for T-032) | none | MISSING |
| `docs/ai-development/audits/2026-09-09-development-source-audit` | `docs/design/t024-nordic-first-batch-fact-pack.md` | Fact/source approval evidence for first Nordic batch | Optional/important | `origin/arena/01a07be0-salesos-grants` | Present only on remote stale branch; NOT on `main` |
| `TASKS.md` (T-017/T-018) | AI provider abstraction + model eval fixtures | Reproducible AI autofill/quality evals | NO (product scope gated) | none | MISSING (blocked) |
| `README.md` / `docs/DATA-MODEL.md` | JSON Schema for `Grant`/`CompanyProfile` | Schema validation shared with JS | NO (currently TypeScript type + validator is authoritative) | none | MISSING (acceptable today) |
| `docs/ARCHITECTURE.md` | Deployment / infra manifests | Production deployment | NO (standalone sidecar decision) | none | MISSING (intentional) |
| `data/grants/*.json` sources | Live machine-readable source API endpoints | Automate freshness/reconciliation | NO — manual Human-verified sources are the current protocol | EU Funding & Tenders Portal API, GDP API, national pages | NOT_USED (manual) |
| `docs/design/d11-sources-*.md` | PDFs / primary source snapshots | Exact quote evidence | Some referenced PDFs are not in repo (e.g. Innovationsfonden guidelines); only URLs are tracked | official agency pages | URL_ONLY (no local copy) |

## Classifications

| Classification | Item |
|---|---|
| SOURCE_OF_TRUTH | `data/grants/*.json` catalog, `src/*` code, `AGENTS.md`/`TASKS.md`/`HUMAN-DECISIONS.md` governance |
| REQUIRED | SalesOS host repo/endpoint (HD-014), `.env.example`, auth/permission model, OpenAPI/schema before public API |
| REFERENCE_ONLY | T-024 fact-pack, source sheets, historical audits |
| GENERATED | `lib/` (tsc output), `data/runtime/state.json` (runtime) — gitignored |
| ARCHIVE | `docs/ai-development/archives/`, immutable audits |
| OPTIONAL | AI provider abstraction, JSON Schema, deployment manifests |
| OBSOLETE | `docs/design/d11-hd012-decision-pack.md` note-only recommendation superseded by HD-012 |

## Missing referenced files found during this audit (external, not owned)

| Source | Expected | Purpose | Required? | Status |
|---|---|---|---|---|
| `https://ec.europa.eu/info/funding-tenders/.../apis` | API documentation | Automate EU grant freshness | Optional | Not fetched in this audit; T1 source |
| `https://gdphub.se/` | Swedish public funding-data APIs | Funded-project/org signals | Optional | Not fetched in this audit; T1 source |
| National Nordic primary pages | Live page snapshots | Row fact verification | Per data protocol | Re-fetch each time before encoding; current `checkedOn` 2026-09-07/08 |
