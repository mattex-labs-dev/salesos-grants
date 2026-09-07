# BLOCKERS.md — active blockers for `salesos-grants`

A blocker is anything that stops a `TASKS.md` entry from moving to `READY` or `DONE`.
Anyone may add one. OpenClaw verifies it against repository evidence. Only the party that
resolves it closes it (with date and evidence). Human decisions live in `HUMAN-DECISIONS.md`
and are referenced here, not duplicated.

| ID | Blocks | Description | Unblocked by | Status |
|---|---|---|---|---|
| BL-003 | safe autonomous merges / required checks on `main` | T-004's CI workflow has landed on `main` via PR #3 and is locally verified (Node `{20,22}` × TZ `{UTC, Europe/Stockholm, Pacific/Auckland}` + CLI smoke), but GitHub Actions is currently broken at runner/job-launch level (BL-014) and the integration still cannot inspect or set branch protection (`/branches/main/protection` → 403). Required checks cannot be safely finalized until a green `main` run exists. | BL-014 resolved + Human marks the six `build-test (node, tz)` contexts required under HD-004 | **OPEN — awaiting Human after BL-014** |
| BL-007 | T-009 | Deleting `scripts/publish-github.sh` is destructive. (B-3) | HD-006 | **OPEN** |
| BL-008 | T-010 | Deployment model unknown (sidecar behind proxy vs public), so CORS/auth policy cannot be chosen. Host repo `GuyverX2/salesos` does not exist. (R-6, D-4) | HD-007 | **OPEN** |
| BL-013 | product decision: should `web/` ship in npm? | PR #3 is merged, so the temporary main-truth issues from PR #2 are resolved: the rejected `asBool(0|1)` coercion is gone, T-006 strict semantics are on `main`, and PR #2's REST surface remains deliberately unfixed under T-010/HD-007. The only remaining BL-013 decision is packaging scope: `package.json.files[]` keeps T-008's tightened package (`lib`, `data/grants`, README/LICENSE), so `web/` (≈2.9 MB media) and `docs/` are not shipped with npm unless the Human chooses that distribution model. | HD-002 outcome decides whether the agent console assets in `web/` belong in the package (or stay repo/runtime-only); HD-002 now explicitly carries this sub-question | **OPEN — BL-013(3) only** |
| BL-015 | T-020 WP5–WP6 / future Nordic catalog encoding | D11 Nordic encoding remains blocked on HD-012. PR #5 delivered only the investigation plan + Danish source sheet with no `data/grants/` changes. Schema/product gaps remain: `amount.currency` currently only SEK/EUR, profile fields/de minimis are SEK, Finland deadlines use a different civil timezone, EU program de-dup policy, and first-batch scope. | HD-012 | **OPEN** |
| BL-014 | green signal on `main`; then HD-004 required checks | **CI-run on `main` 2026-09-06 00:35 UTC is red despite identical content being green locally: all six matrix jobs die after ~2 s with zero steps; GitHub refuses rerun with “its workflow file may be broken”.** A/B falsified the workflow-text theory: byte-identical YAML on the branch fails the same way after ~00:35 UTC. Remaining hypotheses are repo/org Actions setting, billing/quota, policy change for agent/bot-triggered Actions, or runner availability. Agents cannot fix repository settings, billing, or branch protection; local content is verified green (`npm test` 50/50 + legacy smoke + 5 TZ). T-019 push/PR runs `34003981054`/`34003987317`, `34004028392`/`34004030178`, and `34004531777`/`34004534379` reproduce the same zero-step failure, while GitGuardian passes. Extra API diagnostics (2026-09-06): workflow `CI` is `active`, check-run outputs for failed jobs have null title/summary/text, and `/actions/permissions` is 403 to the integration. | Human checks the run pages (`34001680508`, `34002145121`, `34003981054`, `34003987317`, `34004531777`, `34004534379`, `34004770738`), repo/org Actions settings + billing/quota, then reruns from the GitHub web UI after the setting/quota issue is fixed; once green, finish HD-004 required checks | **OPEN — awaiting Human** |

**Note:** HD-005 Q6 (VGR Göteborg-area exclusion) remains pending in `HUMAN-DECISIONS.md`; it is not encoded until the Human gets an answer from VGR.

## Closed

| ID | Was blocking | Resolution | Closed |
|---|---|---|---|
| BL-016 | T-021 | HD-013 decided by Human: implement only Vinnova Test/demo SMF 2026 and Energimyndigheten CETPartnership 2026; leave LIFE/I3/Klimatklivet/Innovation Fund IF26 as watch/research backlog. | 2026-09-07 |
| BL-012 | PR #2 merge integrity | Human merged PR #2; PR #3 resolved the conflicts with T-006/T-008 semantics winning where required. Remaining packaging decision moved to BL-013. | 2026-09-06 |
| BL-011 | direct-push incident / trust in `main` | PR #1 reverted the unsafe deploy script, HD-010 identified the pusher as the Human’s other local agent tool, and subsequent integration went through PRs. Residual required-check work is tracked by BL-003/BL-014. | 2026-09-06 |
| BL-009 | T-005 ↔ T-006 concurrency | Sequential ordering was enforced: T-005 validator landed before T-006 engine semantics in PR #3; op names (`countIn`, `includesAny`, strict `eq`) are agreed and merged. | 2026-09-06 |
| BL-005 | T-006, T-007 facts | HD-005 rows 1–5 were confirmed and PR #3 merged T-006/T-007. Remaining VGR Göteborg-area exclusion is tracked directly as HD-005 Q6 and will feed a future follow-up, not the already-merged tasks. | 2026-09-06 |
| BL-001 | all tasks | Governance files committed (`4ca4d10`); HD-000 accepted by Human | 2026-09-05 |
| BL-004 | T-002, T-003 | HD-003 decided: Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` | 2026-09-05 |
| BL-006 | T-008 | HD-001 decided: redact from package + synthetic fixture; real profile git-ignored | 2026-09-05 |
| BL-010 | merge of this branch; T-003; T-004 | HD-009 decided: rewrite tooling retired; branch rebased onto `75ea1c2` (no conflicts); HD-003 kept. `main` = `75ea1c2` is the build base from now on. | 2026-09-05 |
| BL-002 | T-002, T-004, any `DONE` claim | T-002 done (PR #3, Arena impl. on Human direction): `applicationWindow` = Europe/Stockholm calendar dates (`src/engine/deadlines.ts`, decision in DATA-MODEL.md); `node --test` suite green under UTC / Europe/Stockholm / Pacific/Auckland / Etc/GMT-14 / Etc/GMT+12 (26/26 each); explicit R-10 regression test in `test/deadlines.test.mjs`. | 2026-09-05 |

## Dependency sanity (verified 2026-09-06 by OpenClaw/Arena)

- Open blockers are exactly **BL-003, BL-007, BL-008, BL-013, BL-014, BL-015**. HD-002 now explicitly carries BL-013(3); HD-005 Q6, HD-006, HD-007 and HD-008 remain pending Human decisions; Q6 is not encoded until VGR answers.
- PR #3 is merged on `main` (`0278e33`), so T-002/T-003/T-004/T-005/T-006/T-007/T-008/T-011/T-012 are DONE. T-004 content exists on `main`; BL-003 now means only “make the green CI contexts required”, blocked by BL-014 until a green main run exists.
- Current autonomous queue from the Human instruction: BL-014 is Human-owned; no VGR Q6 answer is present; T-019 is now in PR #4 REVIEW. Re-check on `kör nästa` found no READY code task: T-009 and T-010 remain blocked by HD-006/HD-007 respectively; T-014/T-015/T-018 need host/security/product decisions; T-016/T-017 need explicit prioritisation/scope; T-020 investigation is DONE via PR #5; future Nordic encoding remains BL-015/HD-012-blocked. T-021 is now in REVIEW on PR #4 after HD-013 default approval and local green verification.
- No dependency cycles in the current board: T-019 depends on T-006 ✅ and is implemented on the session branch; T-020 is docs-only and merged; T-021 depends on T-005/T-006 ✅ and is implemented on the session branch; T-010 depends on T-005 ✅ but is HD-007-blocked; T-014/T-015/T-018 are partially delivered via PR #2 but still blocked pending product/host/security decisions.
