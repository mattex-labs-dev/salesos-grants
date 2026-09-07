# BLOCKERS.md — active blockers for `salesos-grants`

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-003 | safe autonomous merges / required checks on `main` | T-004's CI workflow has landed on `main` and is locally verified, but GitHub Actions is still broken at runner/job-launch level (BL-014) and the integration cannot inspect or set branch protection (`/branches/main/protection` → 403). Required checks cannot be safely finalized until a green `main` run exists. | BL-014 resolved + Human/admin/other-AI marks the six `build-test (node, tz)` contexts required under HD-004 | **OPEN — awaiting GitHub admin/Actions fix after BL-014** |
| BL-014 | green CI signal on `main`; HD-004 required checks | **GitHub Actions fails at job-launch level since ~00:35 UTC 2026-09-06: all six `build-test` jobs die after ~2–4 s with zero steps, on `main` and on PR branches with byte-identical YAML**. Local content is verified green. The Arena integration gets 403 on Actions/protection settings, so this is delegated to a GitHub-admin-capable Human/agent rather than treated as a code blocker for local development. The post-merge `main` run at `a84cd6e` reproduces it: run `34081862007`, six jobs, each `steps: []`. PR #8 head `bb0bd7b` reproduces it again in run `34147304576`: all six jobs failed in 1–2 seconds with zero steps; no repository command ran. GitGuardian passed on the earlier merged PR. | Human/admin-capable AI checks run pages + repo/org Actions settings/billing/quota/runner policy, then reruns from GitHub web UI/API and configures required checks once green | **OPEN — delegated, not a local-code stop signal** |
| BL-015 | T-024 / future Nordic catalog encoding | D11 Nordic encoding is no longer blocked by an open Human decision: HD-012 is DECIDED and PR #7/T-023 is merged to `main` (`18b16f0`). Encoding is still blocked until the full-model prerequisite is implemented: local currencies beyond SEK/EUR, fail-closed monetary rule/profile semantics, optional per-window timezone support, and grant-count test cleanup. | T-029 implemented and reviewed; then T-024 can encode only the HD-012 shortlist with official sources and current `checkedOn` evidence | **OPEN — engineering prerequisite, not Human-decision wait** |

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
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

## Dependency sanity (verified by Arena Audit #2; refreshed 2026-09-07 through PR #8)

- Open blockers are exactly **BL-003, BL-014, BL-015**. BL-014 is delegated to a GitHub-admin-capable Human/agent and does not stop local work, but it still blocks trustworthy GitHub checks and required-check configuration.
- PR #4 is merged on `main` (`a84cd6e`), so T-021/T-022/T-026/T-027/T-028 are integrated. PR #8 is now open with T-030/T-029/T-031/T-033/T-034 in REVIEW.
- PR #7 is merged on `main` (`18b16f0`): T-023 source sheets + HD-012 decision pack are integrated and HD-012 is DECIDED.
- T-029's prerequisite implementation is in PR #8, but BL-015 remains open until that task receives Human review/DONE; no Nordic grant rows were added.
- No implementation task is READY. No dependency cycle exists: T-024 depends on T-029 review; T-014/T-032 need HD-014; T-018 needs T-014/real outcomes; T-016/T-017 still need explicit product scope/prioritisation.
