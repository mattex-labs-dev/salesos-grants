# AUDIT SCOPE LIMITATIONS — read this before trusting any conclusion

This audit is **complete for `salesos-grants` and non-existent for the rest of the ecosystem.** The master prompt's Definition of Done was **not** met; this document states precisely which clauses failed and what that does to confidence.

## 1. Definition-of-Done scorecard (master prompt §15)

| # | Requirement | Status | Note |
|---|---|---|---|
| 1 | Every accessible repository discovered and classified | ✅ | 14 named; 14 classified (1 verified, 13 `UNCONFIRMED`) |
| 2 | Every **active** repository has verified technical status | ⚠️ | 1 of 13 active. `salesos-grants` fully verified; 12 `NOT ASSESSED` (403) |
| 3 | Open PRs and active branches reviewed | ✅ (this repo) / ❌ (others) | 9 PRs, 3 issues, 16 branches reviewed here; `salesos` PRs #72/#126/#87/#94/#97/#103 not reviewed |
| 4 | Relevant CI workflows evaluated | ✅ (this repo) | 54 runs inspected, runner identified; other repos' CI unknown |
| 5 | Executable tests run where safe and possible | ✅ | 348 tests × 3 timezones + 3 targeted suites + live server |
| 6 | Infrastructure and deployment dependencies mapped | ⚠️ | Shape mapped; **no node access** → `REPORTED` only |
| 7 | Outstanding work identified without duplicates | ✅ (this repo) | 15 tasks + 7 blockers; existing DONE tasks not reopened |
| 8 | P0/P1 blockers have remediation plans | ✅ | B1–B6 with acceptance criteria and effort |
| 9 | Cross-repository dependencies documented | ⚠️ | Only one direction is evidenced; other side is 403 |
| 10 | Prioritised development roadmap produced | ✅ (this repo) / ❌ (ecosystem) | M0–M6 for Grants only |
| 11 | Parallel agent assignments prepared | ✅ | `agent-execution-plan.md`, `execution-queue.json` |
| 12 | Production readiness assessed per product | ⚠️ | 1 product: NO-GO. 13 `NOT ASSESSED` |
| 13 | Findings have evidence or explicit uncertainty | ✅ | `EVIDENCE-INDEX.md` + `REPORTED` tags |
| 14 | Independent review performed or absence recorded | ✅ | `INDEPENDENT-VERIFICATION.md` (self-review, no independent agent available) |
| 15 | Concrete next execution batch ready | ✅ | `NEXT-EXECUTION-BATCH.md` |

**Assessment status: `PARTIALLY COMPLETE` — 9 ✅, 5 ⚠️, 1 ❌. Not marked COMPLETE.**

## 2. The hard constraint

`gh` is authenticated as `Mattex-lab` with an **installation token scoped to one repository**.

```
gh api 'orgs/mattex-labs-dev/repos?per_page=100'  →  ["mattex-labs-dev/salesos-grants"]
gh api repos/mattex-labs-dev/salesos              →  403 Resource not accessible by integration
gh api orgs/mattex-labs-dev                       →  {"public_repos":0,"total_private_repos":null}
```

`total_private_repos: null` confirms **no organisation-admin scope** — even the count of existing repositories is unknowable. The inventory reports 14 because those are the names the master prompt supplied; **there may be more that nobody named.**

No `/repos`, no SSH, no Tailscale, no Docker, no route to MATTEX/ZBOOK/HEL1.

## 3. What this invalidates

| Claim you must NOT make | Why |
|---|---|
| "The MATTEX ecosystem is production-ready / not ready" | 14 of 15 repositories unexamined |
| "SalesOS PR #72 is safe / unsafe" | `salesos` is 403; **not assessed** |
| "Nova and Marketing-AI are independently deployable" | Never inspected |
| "The infrastructure is mapped" | Node-level facts are quoted, not observed |
| "100 % of repositories are inventoried" | Anonymous private repos cannot be enumerated with this scope |
| "All tests in the ecosystem pass" | Only this repository's tests were executed |

## 4. What remains trustworthy

1. Every statement about `salesos-grants` code, tests, CI runs, PRs, issues and branches — executed or directly observed.
2. The NO-GO verdict for `salesos-grants` — it rests on observed failures (failing backup timer quoted from issue evidence, 118-byte archives, absent escrow, absent container build, unenforceable required checks), not on absence of evidence. **Caution:** the backup-timer facts come from issue bodies (`REPORTED`), not from this session; if those issue bodies are wrong, the P0-1/P0-2 ranking would change — but `docs/RUNTIME-RECOVERY.md`'s own "not an operational backup service" admission independently supports the same conclusion from in-repo evidence.
3. The critical path and effort model for this product.
4. The scope findings (`DEC-001`): access is the binding constraint on the whole programme.

## 5. Method transparency

- **No prior report was trusted.** `docs/STATUS.md`, `TASKS.md`, `BLOCKERS.md` and the archived audits were read for *claims*, then checked. Several claims were found stale (see `G-T01`).
- **No tests reported as passing without execution.** Every pass count in this audit is from a command run in this session; CI evidence is labelled as CI evidence.
- **No state was mutated.** Only `npm ci`/build artifacts were produced locally. Nothing was pushed, merged, deleted, restarted or reconfigured. No branch was created or switched. No secret was printed. `docker` was never available, so no infrastructure action was even possible.
- **No production impact.** HEL1, ZBOOK and MATTEX were never contacted.

## 6. To close the gaps

| Gap | Action | Owner |
|---|---|---|
| 12 repositories unreadable | Extend installation scope to read-only on all `mattex-labs-dev` repos (`DEC-001`) | GitHub org admin |
| PR #72 gate unperformed | Run a dedicated audit session with `salesos` access, applying the master prompt's PR #72 criteria verbatim | Agent + admin |
| Infrastructure unmapped | Grant one agent SSH/Tailscale to MATTEX/ZBOOK/HEL1, or have a human run the read-only discovery commands in `hel1-cleanup-plan.md` §4 | Infra owner |
| Two repos 404 | Clarify whether `MATTEX-SUITE` and `nova-release-v1.5` are repos, branches, tags or renamed (`DEC-008`) | Human |
| Repository count unknown | Answer with an admin-scoped `GET /orgs/mattex-labs-dev` and paginated repo listing | Admin |
