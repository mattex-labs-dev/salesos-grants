# Final Audit Report — Development Source, Reuse & Competitive Intelligence

Checked at: 2026-09-09
Repo: `GuyverX2/salesos-grants` @ `6d77c8e813875f6fc5dbe063d85cc1f5182893c9`
Auditor: Arena.ai Agent Mode
Mode: read-only (no tracked file changed; only new audit documentation added under `docs/ai-development/audits/2026-09-09-development-source-audit/`; `node_modules/` and `lib/` are gitignored builds).

## Executive Summary

**Final status: MOSTLY_COMPLETE** for the local/reuse part of the audit, **PARTIAL** for the competitive-intelligence part (limited by not accessing paid competitor analytics or public review APIs), **CRITICAL_GAPS** around the SalesOS host/CRM integration and production security/availability.

### 1. Finns allt eget utvecklingsmaterial säkrat?

- **Source code: yes.** Working tree clean, HEAD == `origin/main`, full history now fetched (113 commits), no local-only commits, no P0 risk.
- **Critical knowledge is safe** in `TASKS.md`, `HUMAN-DECISIONS.md`, `BLOCKERS.md`, `AGENTS.md`, `docs/STATUS.md`, immutable audits, and `data/grants/*.json` with `sources[]`/`checkedOn`.
- **One useful document is not on `main`**: `docs/design/t024-nordic-first-batch-fact-pack.md` exists only on `origin/arena/01a07be0-salesos-grants` (P2; archive before any branch cleanup).

### 2. Finns opushat eller lokalt arbete som riskerar att förloras?

No. No dirty tree, no untracked files, no staged files, no local-only commits. The active branch `arena/01a08877-salesos-grants` is byte-identical to `origin/main`, so a sandbox reset loses nothing. The only historical "orphan" risk is the remote-only fact-pack and stale PR #10 branch, both preserved on GitHub.

### 3. Saknas några egna repo eller resurser?

- Only one Git repo is accessible (`GuyverX2/salesos-grants`). `gh repo list` returns exactly one repo.
- The **SalesOS host/CRM repository or endpoint is not present or configured**. It is required for T-014/T-032/T-018. Human must answer **HD-014**.
- No `.env.example`, no OpenAPI/JSON Schema, no deployment manifest, no tenant auth model, no AI provider abstraction/eval fixtures.

### 4. Vilka egna repo innehåller mest återanvändbart material?

Only one repo. Within it, the most reusable material is:
- `src/engine/` (match/geo/deadlines/reminders/ics/strategy/briefing/checklist/dispatch/outcomes) — deterministic, typed, tested.
- `src/persist.ts` — durable local runtime state (versioned, locked, atomic, recoverable).
- `src/catalog.ts` + `data/grants/*.json` — human-verified bilingual catalog with provenance.
- `src/api/server.ts` + `web/` — internal sidecar + console patterns.
- `docs/design/salesos-host-contract.v1.md` — the closest thing to an integration contract, and the HD-014 checklist.

### 5. Vilka open-source-resurser bör vi utvärdera?

Priority candidates (verify license/release before import):
- **MCP SDK** (MIT) — AI tool boundary; adopt when AI arrives.
- **OpenFeature** (Apache-2.0) — feature-flag standard; adopt when flags are required.
- **OpenTelemetry** (Apache-2.0) — observability; adopt before production.
- **SpiceDB/Oso/Casbin/Ory/Keycloak** — authz/identity when tenant isolation is needed.
- **Temporal/Inngest/Trigger.dev/Hatchet** — durable workflows if live dispatch/approvals are required (not now).
- **cmdk / shadcn+Radix** — command palette / component layer if React adopted.
- **Qdrant/pgvector** — semantic search if AI matching is introduced.
- **json-rules-engine** — reference only; current engine is better suited.

### 6. Vilka externa vendors är relevanta?

Current runtime vendors: **none** (by design).
Relevant future vendors:
- **LLM/embedding providers** (Anthropic, OpenAI, Google, Mistral/DeepSeek/Qwen/GLM, Cohere/Voyage) — only behind a provider-agnostic abstraction.
- **EU Funding & Tenders Portal API** and **GDP Swedish funder data APIs** — free/open data for future freshness/project signals.
- **Email/SMTP + calendar APIs** — if alerts/meetings become productized.
- **Cloud host** — if sidecar is deployed (secret manager, reverse proxy, TLS).
- **GitHub** — currently has broken Actions job launch (BL-014) and 403 on branch-protection API; needs admin.

### 7. Vad gör konkurrenterna bättre?

- **Guided intake** (GRNTS, GrantsFinder, Subsdy): 2-minute profile → matches.
- **AI matching/drafting/agent** (Subsdy AI Grant Agent, OpenGrants AI writer, GetGrant): broad AI affordance.
- **SEM depth / partner search** (Subsdy, GrantHive): semantic keyword search + consortium partner matching.
- **Nonprofit grant management depth** (Instrumentl, OpenGrants): trackers, tasks, CRM integrations.
- **CRM UX and automation** (Attio, HubSpot, Clay, Agentforce): command palettes, automation depth, agentic assistants.
- **Breadth** (GetGrant, Subsdy): much wider country/programme coverage.

### 8. Vad gör de sämre?

- Many competitors treat eligibility as binary and don't surface **unknown/unverifiable** facts honestly.
- Most don't show **per-rule source evidence** or `checkedOn`; users can't see why a grant is "match".
- Several push user to **paid consultants/marketplace** rather than producing the answer.
- General CRM platforms are **complex/expensive** and not grant-domain-specific.
- AI "fit score" is often **opaque** and risks hallucinated facts; few have provenance gates.
- Competitor catalog data is often **broad but shallow** in Sweden/Nordics; accuracy and legal caveats suffer.

### 9. Vad bör vi fast-follow?

- Guided company profile intake.
- AI-assisted drafting (with human gate + provenance, not unverified facts).
- Match-explanation UI (per rule + source link).
- Deadline/task automation (alert → CRM task).
- Command palette + keyboard a11y.
- OpenAPI/schema and authz before public exposure.
- Basic outcome tracking once host integration exists (T-018).

### 10. Vad bör vi uttryckligen inte kopiera?

- Competitor source code, visual assets, logos, proprietary text, trade dress, private APIs, or confidential behavior (per §29 of the audit brief).
- Opaque "AI match score" without evidence; it is a copying risk and a trust risk.
- GPL-heavy dependencies (e.g. Typesense core) without license review.
- Competing flat profile model (superseded `*Local` design in stale PR #10).
- The practice of treating "match" as binary when facts are unknown — we keep `needs-review`.

### 11. Vad kan vi bygga som blir verkligt svårt att konkurrera med?

1. **Human-verified, source-sited Nordic/EU grant catalog** with `checkedOn`, per-rule eligibility, and bilingual `watchFor` caveats. Requires sustained editorial/factual work + Human fact gate → a moat.
2. **Evidence-carrying advisor**: every match result shows rule outcomes, follow-up questions, sources, freshness, and explicit unknowns.
3. **Truthful unknown semantics**: `unknown` → `needs-review`; no silent accept; no FX; no inferred facts. Competitors optimizing for confidence will find it hard to copy the discipline.
4. **Deterministic, zero-dependency, timezone/currency-safe engine** with strong tests (141 × 3 TZ) — auditable, portable, low operational burden.
5. **Trust-first AI boundary**: when AI is added, run it behind a model adapter + MCP, keep Human fact gate, provide provenance and eval harness. This is cultural and difficult to copy.

### 12. Vilka fem utvecklingsåtgärder ger störst värde nu?

1. **Answer HD-014** (SalesOS host contract) — unblocks T-014/T-032/T-018 and determines sys-of-record, auth, live dispatch. **P1**
2. **Fix GitHub CI signal (BL-014/BL-003)** via Human/admin — restore trustworthy merge gate. **P1**
3. **Add `.env.example` + production deployment/secret guidance** — before any real deployment. **P2**
4. **Build match-evidence UI** — surface rule outcomes, follow-up questions, sources and `checkedOn` in console/API consumers; direct trust differentiator. **P2**
5. **Add guided company-profile intake + convert unknowns into follow-up CRM tasks** (post-HD-014) — matches market expectation and feeds the advisor loop. **P2**

## Delivered artifacts

- `LOCAL_REPO_INVENTORY.md`
- `LOCAL_ONLY_WORK.md`
- `CURRENT_STATE.md`
- `DEVELOPMENT_SOURCE_MANIFEST.yaml`
- `CROSS_REPO_REUSE_MAP.md`
- `CROSS_REPO_DEPENDENCY_GRAPH.md`
- `MISSING_REFERENCED_FILES.md`
- `SOURCE_ACQUISITION_PLAN.md`
- `EXTERNAL_TECHNOLOGY_MAP.md`
- `BUILD_BUY_REUSE_MATRIX.md`
- `COMPETITOR_CAPABILITY_MATRIX.md`
- `COMPETITOR_PAIN_POINTS.md`
- `DIFFERENTIATION_REGISTER.md`
- `VENDOR_DEPENDENCY_MAP.md`
- `DEVELOPMENT_INTELLIGENCE_BACKLOG.md`
- `DEVELOPMENT_WATCHLIST.md`
- `FINAL_AUDIT_REPORT.md`

## Status ratings

| Dimension | Status |
|---|---|
| LOCAL SOURCE PRESERVATION | **COMPLETE** — clean working tree, provenance docs, full history fetched, no P0 loss risk |
| REUSE MATURITY | **HIGH (within repo) / UNKNOWN (cross-host)** — internal reuse is well-tested; cross-repo reuse cannot be assessed until SalesOS host repo/endpoint exists |
| COMPETITIVE INTELLIGENCE MATURITY | **PARTIAL** — strong public product/plan research; no paid competitor analytics, no app-store/review API full corpus, no competitor internal data |
| EXTERNAL DEPENDENCY MATURITY | **GOOD by design** — zero runtime deps; but production security (authz, CSP, live dispatch, tenant isolation) and API contract are not ready |
| DEVELOPMENT SOURCE COMPLETE (overall) | **MOSTLY_COMPLETE / PARTIAL** — development source is preserved and reusable; the ecosystem/competitive picture has a CRITICAL_GAP at the SalesOS host layer |
