# MATTEX Repository Documentation & Decision Governance v1.0
Date: 2026-11-01
Scope: all active repositories in mattex-labs-dev, plus archived repos as read-only historical sources.

## Non-negotiable rules
1. A decision is CURRENT only if supported by the repository's authoritative branch, a dated accepted ADR or approved decision entry, and no later supersession. Otherwise mark UNVERIFIED.
2. Preserve historical decisions verbatim or with immutable git references. Mark SUPERSEDED, REJECTED, DEFERRED or HISTORICAL, with successor ID and timestamp. Never silently delete.
3. One authoritative home per subject. Existing docs/DECISION-REGISTER.md, docs/STATUS.md, ADRs and release notes take precedence over creating duplicates.
4. Every decision receives a unique ID, date, scope, rationale, alternatives, owner/approver, state, affected repositories, code refs (commit/PR), verification evidence, rollout and rollback impact.
5. On each accepted new decision, update the canonical decision record, affected repo STATUS/ROADMAP/ADR, CHANGELOG or release notes when applicable, cross-repo dependencies, and index links IN THE SAME PR.
6. Any agent must check live git status, ongoing PRs, existing worktrees, and canonical decision records BEFORE making changes. Do not overwrite dirty working trees or merge other's branches.
7. Commit and PR may be automated on isolated branches/worktrees. Production deployment, secrets, destructive operations and security gate overrides require existing explicit approvals. Never bypass NO-GO.
8. CI documentation gate fails when a PR changes architecture, runtime contracts, deployment, security, public API, OIDC, data schema, dependency ownership or product boundaries without a decision-update file or justified no-decision-change declaration.
9. Documentation must distinguish VERIFIED (with commands and timestamp), CLAIMED (unverified), PLANNED, BLOCKED and UNKNOWN.
10. Record snapshot SHA, branch, date, source and environment. Never claim old test results as current.

## Required minimum per repo (reuse existing equivalents)
- README.md: product purpose, ownership, how to run, canonical links.
- docs/STATUS.md: snapshot SHA, deployment/CI status, blockers, last verified date.
- docs/DECISION-REGISTER.md or docs/DECISIONS.md: current / superseded / deferred / rejected.
- docs/adr/: one ADR per material architectural decision, with supersedes links.
- CHANGELOG.md or existing release manifest: version, date, PR, commit, impact.
- docs/ROADMAP.md: prioritized follow-up work and dependencies.
- docs/RELEASES.md when deployed: release, migrations, backup, rollback, observed production status.

## Decision event procedure (mandatory)
A. Search the current register, existing ADRs, PRs and dependent repos.
B. Write proposal with evidence and alternative analysis.
C. Record approval authority and final status (do not infer approval).
D. In the same isolated PR update canonical decision and cross-reference old ID.
E. Update impact docs and versions; run local CI and doc consistency checks.
F. Independent review for security/release-critical decisions.
G. Merge only when PR gates pass; regenerate index and governance report.
H. Deploy only under explicit, existing release authorization; verify results.
I. Store dated report on shared project/development drive when available.

## Precedence when records conflict
Current source code and running deployment are evidence of implementation, NOT automatic authority of a decision.
Accepted latest ADR/decision register controls intended policy, subject to any explicit higher-priority release/security NO-GO.
Old chat messages, agent summaries and stale branches are historical clues only.
Disagreement between policy and code is a BLOCKER, not grounds to silently rewrite history.

## Batch audit execution
1. Enumerate all org repos, archived flags, default branches, tags/releases and open PRs.
2. Inventory README, docs, ADR, decision registers, release notes, manifests and workflows.
3. Extract each explicit decision with date, ID, scope and evidence; cluster duplicates.
4. Build per-repo version timeline from git tags, releases and merged PRs.
5. Produce per-repo: CURRENT-STATE, DECISION-HISTORY, VERSION-HISTORY, DOC-GAPS.
6. Identify conflicting policies across SalesOS, Nova, PropertyX, LegalOS, Rights, Grants, Agent Infra, OpsFabric, Synkrisis and frontend.
7. Apply safe docs-only fixes in isolated worktrees after verifying concurrent activity.
8. Run local validation and create PRs; do not auto-merge conflicting or unsupported decisions.

## DONE criteria
- Every active org repo has documented current snapshot and historical decisions, or explicit UNKNOWN/NO-DECISIONS-FOUND.
- Every material accepted decision has immutable reference and supersession chain.
- All deployment-facing repos have verified release and rollback state.
- CI enforces update-on-decision behavior on affected repos.
- No dirty worktree overwritten, no production configuration changed by the audit.
