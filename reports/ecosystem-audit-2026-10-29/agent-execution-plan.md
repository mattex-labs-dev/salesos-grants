# AGENT EXECUTION PLAN

## 0. Existing orchestration — inspect before inventing (master prompt §9)

This repository **already has** a working multi-agent governance model, defined in `AGENTS.md` and `docs/ai-development/MULTI_AGENT_WORKFLOW.md`:

| Role | Owns | Must not |
|---|---|---|
| **Arena** | architecture/product audit, planning, task decomposition, acceptance criteria, independent review | implement what it reviews |
| **OpenClaw** | orchestration: task selection from `TASKS.md`, dependency/blocker checks, worktree management, routing, status roll-up | write product code; change acceptance criteria |
| **OpenCode** | default implementation worker | start non-`READY` tasks; merge to `main` |
| **Codex** | escalation: hard engineering, security, migrations, regressions | skip Arena review on `review: arena` tasks |
| **Human** | merges to `main`, production deploy, secrets, destructive ops, external fact verification | — |

**Recommendation: reuse this. Do not introduce a second orchestration framework.** The gaps are not framework gaps; they are (a) missing task definitions for M1 work, (b) missing registered tasks for the recovery chains, and (c) stale registers. Fixing those is 1 ED; a new orchestrator is weeks and adds a second source of truth.

## 1. Assignment rules (non-negotiable)

1. **One writing agent per branch.** Parallel work uses separate branches/worktrees only.
2. **This session's branch `arena/445c46b3-salesos-grants` is reports-only.** No product code here; that keeps the audit independent and prevents collision.
3. `feat/official-grants-sources` is **owned by PR #12's author** — off-limits.
4. `main` merges require Human approval, always.
5. HEL1 changes: one change per window, human present, rollback command prepared.
6. No agent may enable `runtimeWrites`, rotate secrets, delete data, or force-push.

## 2. Assignments

### Track A — Recovery (critical path, serial)

| Task | Agent | Branch | Deliverable | Permissions | DoD | Review |
|---|---|---|---|---|---|---|
| `G-T04` repair backup enumeration | **Codex** (root-cause + shell/SSH escaping = escalation class) | `fix/backup-enumeration-repair` | tested helper replacing the SSH/`find -printf` enumeration; rejects malformed/concatenated entries; fails closed on SHA mismatch | repo write; **no** HEL1 write | unit tests for concatenated names, empty output, missing file; `scripts/ci-local.sh` green | Arena |
| `G-T05` adopt snapshot format in scheduled path | OpenCode | `feat/backup-encrypted-format` | scheduled path uses `runtime-snapshot.cjs`; rejects directory-only/empty archives without `--allow-empty` | repo write | tests for empty-archive rejection; docs updated | Arena |
| `G-T06` populated restore drill | **Codex** (data integrity) | `test/populated-restore-drill` | `scripts/ops/restore-drill.cjs` + runbook; produces a signed-off drill log | repo write; local synthetic data only | identical record counts across companies/applications/webhooks/dispatch; corruption + wrong-key rejected | Arena + Human |
| `G-T10` key escrow | Human-led, Codex assists | `docs/key-escrow-runbook` | runbook + restore-from-escrow test procedure | none beyond docs | procedure reviewed by second custodian | Human |

### Track B — Delivery (parallel)

| Task | Agent | Branch | Deliverable | DoD |
|---|---|---|---|---|
| `G-T08` container CI | OpenCode | `ci/docker-build-smoke` | `docker build` + smoke + `compose config` + digest in `ci.yml`; rollback doc | image smoke green in CI; digest recorded |
| `G-T09` HEL1 public host | **Human** executes, agent observes/verifies | `docs/public-host-verification` | verification record per `docs/deployment/public-host-grants-salesos-se.v1.md` | all smoke checks pass; backend unreachable from internet |

### Track C — Governance (parallel, privileged)

| Task | Agent | Deliverable |
|---|---|---|
| `G-T03` runner isolation + required checks | **Human/admin** (API is 403 to agents) | isolation verification note; six `build-test` contexts required; up-to-date + no-force-push rules |
| `G-T01` register refresh | Arena | `BLOCKERS.md`/`TASKS.md`/`docs/STATUS.md` corrected: BL-014 runner half satisfied with run ids |
| `G-T13` branch retirement | Arena (with human approval) | 14 branches archived+deleted; `PRODUCTION-TODO.md` harvested |

### Track D — Product (not on GO path)

| Task | Agent | Branch | Note |
|---|---|---|---|
| `G-T11` PR #12 fact verification | **Human** (authority sources) + Arena (structure) | existing `feat/official-grants-sources` | only the PR author may push; everyone else reviews |
| `G-T16` SalesOS proxy E2E | Codex | `test/salesos-proxy-e2e` | **requires `salesos` access (403)** |
| `G-T12` release management | OpenCode | `chore/release-process` | changelog + tag + digest record |

### Explicitly NOT assigned (blocked)

| Task | Why | Who can do it |
|---|---|---|
| Ecosystem audit of 14 repositories | 403 | an installation with broader repository grants |
| `X-01` salesos PR #72 / #126 / #87 / #94 / #97 / #103 | 403 | agent with `salesos` access |
| HEL1 cleanup execution | no route | human/agent with HEL1 access |

## 3. Handoff format (required from every agent)

```
TASK: <id>            BRANCH: <name>       COMMIT: <sha>
DELIVERABLE: <what changed>
EVIDENCE: <commands run + outputs + test counts + run ids>
DO-NOT-TOUCH: <files/areas this change deliberately avoided>
RESIDUAL RISK: <what remains unproven>
REVIEW NEEDED: arena | human | none
```

## 4. What must never be parallelised

- Two writing agents on one branch or worktree.
- Any two HEL1 changes in the same window.
- Enabling `runtimeWrites` while any recovery task is open.
- Merging to `main` while CI is red (demonstrated failure: PR #11).
- Editing `BLOCKERS.md`/`TASKS.md` from two agents simultaneously (this is how the current staleness happened).
