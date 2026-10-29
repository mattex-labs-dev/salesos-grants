# RISKS AND BLOCKERS

## 1. P0 risks — data integrity and security (ranked)

| Rank | Risk | Evidence | Impact if unmitigated | Mitigation |
|---|---|---|---|---|
| **1** | **Unrecoverable loss of customer runtime state.** No populated restore ever demonstrated; off-host timer failing; "successful" backups were 118-byte directory-only archives. | Issue #6; `docs/RUNTIME-RECOVERY.md`; `I-01` | Total, permanent loss of the only durable product asset, with a documented false sense of safety | `G-T04`→`G-T05`→`G-T06`; **do not enable `runtimeWrites` before all three are green** |
| **2** | **Silent failure.** No alerting exists anywhere; the 2026-10-23 failure was invisible for days. | Issue #6; repo has no alerting config (`N-03`) | Any future backup failure is undetected → risk 1 recurs invisibly | `G-T07` with a deliberate failure test |
| **3** | **Key escrow absent.** AES-256-GCM with a 32-byte key file; escrow documented as "mandatory", does not exist. | `docs/RUNTIME-RECOVERY.md`; `F-13` | Key loss = unrecoverable ciphertext. A single lost laptop destroys all data. | `G-T10`, two-custodian offline escrow + restore-from-escrow proof |
| **4** | **Self-hosted runner executes untrusted PR code with unverified isolation.** | `G-11` (runner runs PRs), `G-12` (403), `ci.yml` `on: push:` unfiltered (`F-04`) | Supply-chain path from a branch push into the developer network / HEL1 reachability | Narrow triggers now; verify isolation (`G-T03`); make runner ephemeral |
| **5** | **No enforced merge gate.** PR #11 merged 91 s after CI failure; `main` red for 24 min. | `G-20`, `G-13` (403) | Regressions reach `main` and therefore any deployment built from it | `G-T03` part 1; negative-test a red merge |

## 2. P1 risks

| Risk | Evidence | Impact | Mitigation |
|---|---|---|---|
| Image never built; compose never validated | `N-01`, `N-04` | "Deployment" today is unverified theory; first real deploy is the first test | `G-T08` |
| Deployment unverified on HEL1; deployed revision `036376e3…` ≠ `main` | `I-01`, `G-17` | Production may not be running the audited code; TLS/proxy behaviour unproven | `G-T09` |
| No release artifact identity | `N-02`, `N-08` | Rollback impossible in practice; no traceability from deploy to commit | `G-T12` |
| Human availability is the bottleneck | roadmap | Timeline slips without engineering cause | Pre-book HEL1 window, admin identity, second custodian |
| Stale registers cause duplicate work | `F-15`, `F-16`, `F-17`, `F-19` | Agents re-verify green CI work; raises the chance of contradictory conclusions across sessions | `G-T01` |

## 3. P2 risks

- `MAX_DISPATCH_LOG_ENTRIES = 2000` truncates silently → a very old reminder could be re-sent once dispatch is ever enabled (`G-D12`, accepted).
- Webhook host allowlist unset by default → SSRF protection relies on the IP policy alone (`G-D13`, accepted because dispatch is OFF).
- 14 stale branches + duplicated audit trees increase the chance of an agent working from a superseded document (`G-T13`, `G-T17`).
- `docs/STATUS.md` mixes historical and current claims in one newest-first log; readers can quote a 2026-09-28 paragraph as current.

## 4. Explicitly out-of-scope risks (not assessed — cannot be)

| Risk | Why not assessed |
|---|---|
| SalesOS Core PostgreSQL authority, IMAP failover, stale-writer isolation (PR #72) | `salesos` returns **403** |
| Nova / Marketing-AI / PropertyX / LegalOS / media-studio / rights readiness | 403 |
| agent-infra / agent-console / mattex-dev-broker (shared platform) | 403 |
| synkrisis-core / synkrisis-web | 403 |
| HEL1 abandoned containers/volumes/vhosts, Keycloak clients, stale deployments | no route |
| Cross-node network/secret distribution | no route |
| GitLab mirrors / backup repositories | no evidence of existence |

## 5. Blocker register

| ID | Blocker | Type | Who can clear it | Blocks |
|---|---|---|---|---|
| `X-01` | 12 sibling repositories (of 14 unassessed) return 403 | access | GitHub org admin / installation owner | Ecosystem audit; **PR #72 gate**; integration verification |
| `X-02` | SSO / per-user identity / tenancy decision | decision | human (supersedes HD-014) | Any multi-customer deployment claim |
| `X-03` | Runner inventory API 403 | access | admin identity | Runner isolation verification |
| `X-04` | Branch protection API 403 | access | admin identity | Required checks |
| `X-05` | No route to MATTEX / ZBOOK / HEL1 | access | infrastructure owner | Deployment verification, cleanup execution |
| `X-06` | HEL1 resource inventory unknown | access | HEL1 access | Cleanup assessment |
| `X-07` | `MATTEX-SUITE`, `nova-release-v1.5` return 404 | identity | human clarification (repo vs branch vs renamed) | Ecosystem inventory completeness |

## 6. The master prompt's PR #72 gate — verbatim, unsatisfied

> *Do not infer production safety from isolated PostgreSQL tests alone. Verify durable stale-writer protection, real failover behavior, authorization boundaries, migrations, production-equivalent database roles, rollback and independent review. Mark production readiness NO-GO until every required release gate is supported by evidence.*

**Status: NOT PERFORMED — `X-01`.** The PRs live in `mattex-labs-dev/salesos`, which this session cannot read (403). No inference has been made in either direction. **`salesos` production readiness therefore remains NO-GO by default**, and nothing in this audit should be read as clearing it.

Note the one genuinely transferable finding: this repository's own stale-writer mechanism (`src/persist.ts`, lock steal gated on proof the recorded owner process is dead, release gated on still owning the lock; `test/persist.test.mjs` 18/18) is a **good pattern worth comparing against** whatever `salesos` PR #72 does — but a JSON file lock is not evidence about a PostgreSQL failover topology, and must not be treated as such.

## 7. Risk posture summary

| | |
|---|---|
| Risks that keep production at **NO-GO** | 5 P0 items, all observed failures or verified absences |
| Risks needing only process discipline | 4 P1 items (`G-T03`, `G-T08`, `G-T09`, `G-T12`) |
| Risks that cannot be sized in this session | 7 blockers (`X-01`–`X-07`) |
| Single most dangerous action available today | Enabling `runtimeWrites` on HEL1 |
| Single most valuable action available today | `G-T04` (repair backup enumeration) |
