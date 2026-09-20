# BLOCKERS.md — active blockers for `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-17 — BL-003/BL-014 remain open (external). **BL-018 added:** two remote
> branches (`arena/01a0a9fb-salesos-grants`, `task/T-050-opencode-go-client`) have **unrelated
> history** to `main` after GitHub squash merges and must not be merged.

**2026-09-18 — PR #17 was merged with a merge commit, deliberately.** The squash merges that
created BL-018 are why: a merge commit keeps `arena/01a0acb2-salesos-grants` a genuine descendant of
`main` (`git merge-base --is-ancestor origin/arena/01a0acb2-salesos-grants origin/main` is true), so
the branch remains usable for follow-up work instead of becoming a third orphan. BL-018 itself is
unchanged — the two old branches still must not be merged or reused.

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-018 | merge integrity of `main` (stale squash-orphaned branches) | Two remote branches carry **unrelated history** to `main` (no common ancestor) because their PRs were squash-merged, and each one's tree is *behind* `main`. Measured 2026-09-17 with `git merge-base` + `git diff origin/main origin/<branch>`: (a) `origin/arena/01a0a9fb-salesos-grants` (`845c94b`) deletes `src/ai/opencode-go.ts`, `test/opencode-go.test.mjs` and 6 lines of `src/index.ts` — i.e. the T-050 work merged in **PR #15** — and modifies `README.md`/`TASKS.md`; its own content (HD-014 DECIDED docs) is already on `main` as `18864cf` via **PR #16**. (b) `origin/task/T-050-opencode-go-client` (`8521eb6`) deletes `docs/HD-014-status-v1.md`, `docs/HD-014-reservations-v1.md` and `docs/MATRIX-REVIEW-2026-09-16.md`, whose content is already on `main` via PR #16. A merge attempt is refused ("refusing to merge unrelated histories"); a forced one would revert merged work — the same failure mode as BL-017. | The Human admin/agent deletes or freezes the two branches once no further review needs them, and merges only branches that are genuine descendants of `main` (`git merge-base --is-ancestor origin/main <branch>`). No code change is required or possible in the repository. | **OPEN — do not merge either branch** |
| BL-003 | safe autonomous merges / required checks on `main` | T-004's CI workflow has landed on `main` and is locally verified, but GitHub Actions is still broken at runner/job-launch level (BL-014) and the integration cannot inspect or set branch protection (`/branches/main/protection` → 403). Required checks cannot be safely finalized until a green `main` run exists. | BL-014 resolved + Human/admin/other-AI marks the six `build-test (node, tz)` contexts required under HD-004 | **OPEN — awaiting GitHub admin/Actions fix after BL-014** |
| BL-014 | green CI signal on `main`; HD-004 required checks | **GitHub Actions fails at job-launch level since ~00:35 UTC 2026-09-06: all six `build-test` jobs die after ~2–4 s with zero steps, on `main` and on PR branches with byte-identical YAML**. Local content is verified green. The Arena integration gets 403 on Actions/protection settings, so this is delegated to a GitHub-admin-capable Human/agent rather than treated as a code blocker for local development. The post-merge `main` run at `a84cd6e` reproduces it: run `34081862007`, six jobs, each `steps: []`. PR #8 head `bb0bd7b` reproduces it again in run `34147304576`: all six jobs failed in 1–2 seconds with zero steps; no repository command ran. GitGuardian passed on the earlier merged PR. | Human/admin-capable AI checks run pages + repo/org Actions settings/billing/quota/runner policy, then reruns from GitHub web UI/API and configures required checks once green | **OPEN — delegated, not a local-code stop signal** |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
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

- Open blockers are exactly **BL-003, BL-014 and BL-018**. BL-018 is a do-not-merge warning about two squash-orphaned remote branches, verified 2026-09-17; the safe source for a merge is any branch for which `git merge-base --is-ancestor origin/main <branch>` succeeds (the T-051 branch does). BL-003 and BL-014 are delegated to a GitHub-admin-capable Human/agent. BL-017 is closed: PR #10 was closed without merging on 2026-09-08. BL-014 is delegated to a GitHub-admin-capable Human/agent and does not stop local work, but it still blocks trustworthy GitHub checks and required-check configuration.
- PR #4 is merged on `main` (`a84cd6e`), so T-021/T-022/T-026/T-027/T-028 are integrated. PR #7 is merged (`18b16f0`): T-023 + HD-012 DECIDED.
- PR #8 is merged on `main` (`2dc7f37`): T-030/T-029/T-031/T-033/T-034 are DONE and BL-015 is closed.
- T-024 (first Nordic batch) is encoded on `arena/01a07d4b-salesos-grants` for Human facts review; no second-batch Nordic row may be encoded without a new sourced sheet + Human facts review.
- No implementation task is READY. T-014/T-032 need HD-014; T-018 needs T-014/real outcomes; T-016/T-017 still need explicit product scope/prioritisation.
