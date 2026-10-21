# BLOCKERS.md — active blockers for `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-11 — BL-003/BL-014 remain open pending a successful hosted run and required-check configuration. Human supplied `self-hosted, linux, x64` and confirmed the runner pool is isolated/ephemeral for PR code; the runner-list API still returns 403 to this integration. The workflow now targets those labels, but no run has verified availability yet. HD-014 is DECIDED for standalone operation (T-014 deferred). **BL-018 is closed:** both historical squash-orphan refs are absent.

**2026-09-18 — PR #17 was merged with a merge commit, deliberately.** The squash merges that
created the former BL-018 show why: a merge commit kept `arena/01a0acb2-salesos-grants` a genuine
descendant of `main`, so follow-up work did not create another orphan. The two old branches have
subsequently been removed from the remote; do not recreate or merge their historical commits.

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-003 | safe autonomous merges / required checks on `main` | T-004's CI workflow is locally verified. Historical GitHub-hosted jobs were blocked at launch by account billing; the workflow now targets the Human-approved isolated self-hosted pool, but its first hosted run is pending. This integration cannot inspect or set branch protection (`/branches/main/protection` → 403), so required checks cannot be finalized yet. | BL-014 resolved by a green six-job hosted run; then an authorized Human/admin marks the six `build-test (node, tz)` contexts required under HD-004 | **OPEN — runner verification and GitHub admin configuration pending** |
| BL-014 | green CI signal on `main`; HD-004 required checks | **Historical GitHub-hosted jobs could not launch:** run `37674536995` (2026-10-07) created all six matrix jobs, each completed in ~3 seconds with `steps: []`; GitHub annotation says account payments failed or the spending limit must be increased. Human confirmed the existing ephemeral/isolated runner labels `self-hosted, linux, x64` on 2026-10-11. `.github/workflows/ci.yml` now targets those labels. The runner-list API still returns 403 to this integration, so runner availability and the first hosted run remain unverified. Local Node/TZ matrix is green. | Run the workflow on the approved runner; if all six matrix jobs pass, have an authorized GitHub admin configure the required checks on `main` | **OPEN — external runner/admin blocker until a green hosted run** |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
| BL-018 | merge integrity of `main` (historical squash-orphan branches) | The obsolete remote refs `arena/01a0a9fb-salesos-grants` and `task/T-050-opencode-go-client` are absent from `git ls-remote --heads origin` on 2026-09-21. Their work was already merged in PR #16/#15; no orphan can now be accidentally merged. Future branches must still be descendants of `main`. | 2026-09-21 |
| BL-015 | T-024 / Nordic catalog encoding | Engineering prerequisite satisfied: T-029 (DKK/NOK model, fail-closed monetary rules, IANA window zones, test cleanup) is implemented, Human-reviewed and **merged to `main` in PR #8 (`2dc7f37`)**. T-024 then encoded the HD-012 first shortlist (DK Innobooster; NO Innovasjonskontrakter + SkatteFUNN; FI Sprint) on `arena/01a07d4b-salesos-grants` with all primary sources re-verified 2026-09-07 and `checkedOn` evidence. | 2026-09-07 |
| BL-017 | merge integrity of `main` | PR #10 (`arena/01a07be7-salesos-grants`, T-029) was a stale pre-reset branch with **unrelated history** (no common ancestor; 92 commits vs `main`'s 1), reported `CONFLICTING`. All its T-029 criteria were already satisfied on `main` via merged PR #8, it carried no unique grant facts, and merging it would have deleted 14 files / ~2 078 lines from `main` (incl. `src/timezones.ts`, six test files, all four Nordic rows, Audit #2, Audit #3, the T-035 source sheet) while reviving a superseded flat-`*Local` profile design. **Closed without merging** by the Arena session on the Human's explicit instruction. | 2026-09-08 |
| BL-016 | T-021 | HD-013 decided by Human: implement only Vinnova Test/demo SMF 2026 and Energimyndigheten CETPartnership 2026; leave LIFE/I3/Klimatklivet/Innovation Fund IF26 as watch/research backlog. | 2026-09-07 |
| BL-007 | T-009 | HD-006 DECIDED 2026-09-06 (delete per recommended default); script removed (`git rm`) in T-009/PR #6. | 2026-09-07 |
| BL-008 | T-010 | HD-007 DECIDED 2026-09-06 (internal sidecar); T-010/PR #6 implements 400/401/404/413, 1 MiB limit, CORS env, API key, `--host` + `127.0.0.1` default. | 2026-09-07 |
| BL-013 | product decision: `web/` in npm? | HD-002 packaging outcome 2026-09-06: `web/` stays out of the npm package (`files[]` unchanged); console remains repo/runtime-only. | 2026-09-07 |
| BL-005 | T-006, T-007, T-019 | HD-005 Q6 2026-09-07: Göteborg-area exclusion is **not encoded** (absent from 2026 VGR pages); both VGR rows keep a customer-visible `watchFor` notice. | 2026-09-07 |
| BL-012 | PR #2 merge integrity | Human merged PR #2; PR #3 resolved the conflicts with T-006/T-008 semantics winning where required. Remaining packaging decision moved to BL-013 and is now closed by HD-002. | 2026-09-06 |
| BL-011 | direct-push incident / trust in `main` | PR #1 reverted the unsafe deploy script, HD-010 identified the pusher as the Human’s other local agent tool, and subsequent integration went through PRs. Residual required-check work is tracked by BL-003/BL-014. | 2026-09-06 |
| BL-009 | T-005 ↔ T-006 concurrency | Sequential ordering was enforced: T-005 validator landed before T-006 engine semantics in PR #3; op names (`countIn`, `includesAny`, strict `eq`) are agreed and merged. | 2026-09-06 |
| BL-001 | all tasks | Governance files committed (`4ca4d10`); HD-000 accepted by Human. | 2026-09-05 |
| BL-004 | T-002, T-003 | HD-003 decided: Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}`. | 2026-09-05 |
| BL-006 | T-008 | HD-001 decided: redact from package + synthetic fixture; real profile git-ignored. | 2026-09-05 |
| BL-010 | merge of this branch; T-003; T-004 | HD-009 decided: rewrite tooling retired; branch rebased onto `75ea1c2` (no conflicts); HD-003 kept. | 2026-09-05 |
| BL-002 | T-002, T-004, any `DONE` claim | T-002 done (PR #3): timezone-safe deadlines + `node:test` matrix green locally. | 2026-09-05 |

## Dependency sanity (verified by Arena Audit #2; refreshed 2026-09-07 after PR #8 merge)

- Open blockers are exactly **BL-003 and BL-014**. BL-018 is closed: its two stale squash-orphan refs are absent from `git ls-remote --heads origin` as of 2026-09-21. The safe source for any future merge remains a branch for which `git merge-base --is-ancestor origin/main <branch>` succeeds. BL-017 is also closed: PR #10 was closed without merging on 2026-09-08. BL-003 and BL-014 are delegated to a GitHub-admin-capable Human/agent; they do not stop local work, but still block trustworthy hosted checks and required-check configuration.
- PR #4 is merged on `main` (`a84cd6e`), so T-021/T-022/T-026/T-027/T-028 are integrated. PR #7 is merged (`18b16f0`): T-023 + HD-012 DECIDED.
- PR #8 is merged on `main` (`2dc7f37`): T-030/T-029/T-031/T-033/T-034 are DONE and BL-015 is closed.
- T-024 (first Nordic batch) is encoded on `arena/01a07d4b-salesos-grants` for Human facts review; no second-batch Nordic row may be encoded without a new sourced sheet + Human facts review.
- No implementation task is READY. HD-014 is DECIDED for restricted standalone operation; T-014 is deferred and T-032 real-send deployment stays off. T-018 still needs real outcome data; T-016/T-017 need explicit product scope. BL-003/BL-014 remain external CI runner/admin blockers.
