# REPOSITORY CLASSIFICATION

Classification follows the master prompt's taxonomy. **A row marked `UNCONFIRMED` means the classification is derived from the prompt's naming and cannot be verified** — it is not a finding.

## 1. Classification taxonomy applied

| Class | Definition | Independent deployment? | May integrate with SalesOS? |
|---|---|---|---|
| SalesOS Core | The SalesOS host/system of record | Own deployment | It *is* the integration point |
| SalesOS standalone product | Complete product, useful alone | Yes | Optional, contract-based |
| SalesOS optional extension | Adds capability to a host | Not alone | Required |
| Shared platform service | Used by several products | Yes | N/A |
| MATTEX infrastructure | Dev/agent/CI infrastructure | Yes | N/A |
| MATTEX-only product | Separate product lineage | Yes | No |
| Experimental / legacy / duplicate | Retirement candidates | No | No |

## 2. Verified classification

### `salesos-grants` → **SalesOS standalone product** with an optional, default-off module role

**Evidence (not assumption):**
- `package.json` name `@salesos/grants`, `bin.salesos-grants`, four documented usage modes (library, standalone HTTP service, CLI, agent console) — README.
- `HD-014` (human, 2026-10-10, clarified 2026-10-21): "Standalone Grants product **plus optional SalesOS module**"; host adapter retained but **disabled**.
- `src/capabilities.ts`: `hostAdapter`, `runtimeWrites`, `liveDispatch` all default **OFF**; invalid values also resolve OFF.
- `src/host/contract.ts` + `GET /v1/contract`: a pinnable SHA-256 digest so a host can integrate without behavioural surprise.
- **Zero runtime dependencies, no database** → it genuinely can run alone on a single volume.
- `compose.production.yml` + `Dockerfile` describe a self-contained single-container deployment bound to loopback.

**Conclusion:** correct classification. It is *not* SalesOS Core (it holds no CRM authority; HD-014 explicitly says the runtime is "not the SalesOS system of record"), and it is *not* an optional extension only (it is fully usable standalone). The dual role is deliberate and well-implemented via the capability mechanism.

**Anti-pattern check (master prompt §2):** does it have "minimal unnecessary coupling"? Yes — zero runtime dependencies, no shared database, no shared auth beyond a single key, and the integration boundary is a versioned contract with a digest. This is the cleanest of the six required properties.

**Two honest caveats:**
1. **Single-tenant by decision** → cannot serve multiple customers without a new decision (`DEC-002`).
2. **The SalesOS side of the contract is unverified** (403). "Optional integration exists" is proven only from the Grants side; the consumer is unproven.

## 3. Unconfirmed classifications (access denied)

| Repository | Classification per master prompt | Verification status |
|---|---|---|
| `salesos` | SalesOS Core | **UNCONFIRMED — 403.** Referenced from issue #3 as the home of the consolidated HEL1 release audit (PR #61) and from the prompt as the home of PRs #72/#126/#87/#94/#97/#103. |
| `nova-prospecting` | SalesOS standalone product | **UNCONFIRMED — 403** |
| `nova-release-v1.5` | Nova release candidate | **UNCONFIRMED — 404.** May be a branch or tag rather than a repository (`DEC-008`). |
| `marketing-ai` | SalesOS standalone product | **UNCONFIRMED — 403** |
| `salesos-media-studio` | SalesOS standalone product | **UNCONFIRMED — 403** |
| `salesos-rights` | SalesOS standalone product | **UNCONFIRMED — 403** |
| `PropertyX` | SalesOS-family | **UNCONFIRMED — 403.** Scope unknown (name suggests a different vertical). |
| `LegalOS` | SalesOS-family | **UNCONFIRMED — 403.** Issue #8 independently corroborates it exists and has its own CI runner. |
| `MATTEX-SUITE` | MATTEX infrastructure | **UNCONFIRMED — 404** |
| `agent-infra` | Shared platform service | **UNCONFIRMED — 403** |
| `agent-console` | Shared platform service | **UNCONFIRMED — 403** |
| `mattex-dev-broker` | Shared platform service | **UNCONFIRMED — 403** |
| `synkrisis-core` | MATTEX-only product | **UNCONFIRMED — 403** |
| `synkrisis-web` | MATTEX-only product | **UNCONFIRMED — 403** |

## 4. Duplicate / retirement candidates

| Candidate | Evidence | Recommendation |
|---|---|---|
| 14 remote branches | 0 unique files vs `main` (`G-22`) | Archive-tag + delete (`G-T13`) |
| `arena/grants-completion` | 1 commit "Initial: SalesOS Grants repo snapshot", 0 unique files | **Never merge** (pre-reset snapshot; cf. incident BL-017) |
| 17 duplicated audit files | `docs/ai-development/audits/2026-09-09-*` duplicated verbatim under `docs/archive/completed/development-intelligence/` (`F-22`) | Consolidate (`G-T17`) |
| `docs/archive/completed/audits/*` vs `docs/ai-development/audits/*` | Same three audit files in both trees | Consolidate |
| No duplicate *repositories* detected | Only one repository is visible | Cannot assess ecosystem duplicates |

## 5. Architecture-rule compliance (master prompt §2) — for the one product audited

| Required property | Status | Evidence |
|---|---|---|
| Standalone operation | ✅ | Runs with zero runtime dependencies on one volume (`R-01`–`R-06`) |
| Optional SalesOS integration | ✅ from Grants side only | Dormant adapter + contract digest; consumer unverified |
| Standardized auth/authz contract | ⚠️ partial | Single shared API key, constant-time compare, fail-closed public guard. **No per-user authz** — by HD-014 |
| Well-defined API/event contract | ✅ | Generated OpenAPI 3.1, 30 paths, bidirectional drift test, `/v1/contract` digest, `/v1/openapi.json` |
| Independent deployment and versioning | ⚠️ partial | Independent deployment shape is sound (`F-05`, `F-06`); **versioning does not exist** (no tags, no changelog — `G-T12`/`N-02`) |
| Minimal unnecessary coupling | ✅ | 0 runtime deps, no DB, no shared services |

**Verdict:** 3.5 of 6 properties fully met. The two partials are `DEC-002` (identity, a deliberate decision) and `G-T12` (release versioning, a real gap).
