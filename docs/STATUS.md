> **2026-10-21 integration boundary clarification:** Grants stays standalone and is also an optional SalesOS module through an already implemented SalesOS-owned proxy; tenant/profile activation is default OFF, host-mode writes and live outbound remain OFF. See HUMAN-DECISIONS.md HD-014.

# STATUS — `salesos-grants`

_Snapshot maintained by OpenClaw at session end and by Arena at each audit. Newest first._

## 2026-11-20 — Grant-id slug invariant and checklist-item id uniqueness

| Item | State |
|---|---|
| Grant `id` invariant (`src/catalog.ts`) | `validateGrant` required only a non-empty `id`, while `CompanyProfile.id` has carried the `/^[A-Za-z0-9_-]{1,128}$/` slug invariant since PR #38. A catalog row whose id contains `/`, whitespace or control characters would be listed by `/v1/grants`, match, draft and freshness yet unreachable at `GET /v1/grants/:id`, by console `#/grant/:id` links, and would pollute ICS `UID`s. `validateGrant` now enforces `GRANT_ID_PATTERN` (same slug), so a malformed catalog edit fails validation and the hot-reload keeps the last good catalog. All 22 shipped ids conform; no `data/grants/*.json` change. |
| Checklist item ids (`src/api/validation.ts`, `src/persist.ts`) | Checklist items are addressed by id — the console toggles `data-item` by id — but duplicate item ids within one application were accepted by both the API payload validation and the runtime-state validation, so duplicates rendered as separate items that flip together. Both layers now reject a duplicate checklist item id within the same application. |
| Verification & safety | Full verify green: Node suite **592 → 599** (`0` failures), Python suite **32/32**, coverage **92.86% lines / 82.31% branches / 92.76% functions**, openapi/handoff/package-boundary/restore-drill (15/15) gates pass. New regression tests: 5 malformed grant-id shapes rejected + 128-char slug boundary accepted (`test/catalog-validation.test.mjs`), duplicate checklist rejected at the API (`test/production-hardening.test.mjs`) and in persisted runtime state (`test/persist.test.mjs`). Capability flags (`hostAdapter`, `runtimeWrites`, `liveDispatch`) remain `false`; `data/grants/*.json` untouched. |

## 2026-11-17 — ICS RFC 5545 folding and server-port boundary validation

| Item | State |
|---|---|
| `.ics` line folding (`src/engine/ics.ts`) | `toIcs()` emitted unfolded content lines; measured catalog-shaped events produced 119–135-octet `SUMMARY`/`DESCRIPTION` lines, violating the RFC 5545 §3.1 limit of 75 octets. Lines are now folded (first line ≤75 octets, continuations one leading space + ≤74 octets) token-by-token so `\,`/`\n` escape pairs and multi-byte UTF-8 characters are never split; unfolding restores the escaped values byte-for-byte, and C0/DEL controls (beyond CR/LF handling) are stripped from text values. |
| Server port boundary (`src/api/server.ts`) | The CLI validated `--port`, but `startServer()` resolved `options.port ?? Number(PORT)` unchecked: `PORT=abc` failed with Node's internal `options.port should be >= 0… (NaN)` message and `PORT=` silently bound an ephemeral port. The resolved port is now validated (integer 0–65535) with an actionable error naming the `PORT` variable / `port` option; valid values (including `0`) behave as before. |
| Verification & safety | Full verify green: Node suite **590 → 592** (`0` failures), Python suite **32/32**, coverage/openapi/handoff/package-boundary/restore-drill gates pass, including new regression tests: every emitted ICS line ≤75 octets with multibyte/escaped content, and `PORT`/`port` rejection for `abc`, empty, fractional, negative and >65535 values. Capability flags (`hostAdapter`, `runtimeWrites`, `liveDispatch`) remain `false`; `data/grants/*.json` untouched. |

## 2026-11-13 — Application boundary hardening, `null`-clearing eligibility invariant, static/ICS/CLI/console fixes

| Item | State |
|---|---|
| `CompanyProfile.id` slug invariant & `POST /v1/companies` boundary (`src/profile.ts`, `src/api/server.ts`, `web/app.js`) | `POST /v1/companies` previously validated shape without `requireProfileIdentity`, turning lowercase/non-ISO `country` or whitespace-only strings into `500 RUNTIME_STATE_CORRUPT` inside persistence, and accepted non-slug `id`s (spaces, slashes, quotes, CRLF) that became unreachable (`404`) at `/v1/companies/:id` and flowed into `GET /v1/report` `Content-Disposition`. `requireProfileIdentity` now enforces `/^[A-Za-z0-9_-]{1,128}$/`, `POST /v1/companies` uses `requireProfileIdentity`, `GET /v1/report` sanitizes the attachment filename, and onboarding `<input name="id">` carries matching `pattern` validation. |
| `Unknown is never a silent pass` on `null`-cleared fields (`src/profile.ts`, `src/engine/match.ts`, `src/persist.ts`, `src/api/server.ts`, `src/api/validation.ts`, `web/app.js`) | Although `validateProfileShape` documented `null` as "explicitly cleared", `PUT /v1/companies/:id` persisted literal `null` values into `state.json`, causing `legacySekValue` / `localMonetaryValue` (`derived.revenueOrBalance`) to evaluate `revenue: null, balanceTotal: null` as `Math.max(0, 0) = 0` (`pass` on SME hard caps instead of `unknown`), while `web/app.js` could never clear optional profile or `requestedSEK` fields once set. Added `stripNullProfileFields`, hardened `match.ts` null handling, enabled `null` clearing on `budget.*`, `localFinancials.*`, and `PATCH /v1/applications/:id` (`requestedSEK`, `notes`), and updated `web/app.js` to send `null` for blanked inputs and reload `/v1/orchestrate` on pipeline status/delete changes so De Minimis headroom stays current. |
| Static serving, `.ics` escaping & CLI argument validation (`src/api/static.ts`, `src/engine/ics.ts`, `src/cli.ts`) | `webRoot()` now normalizes `SALESOS_GRANTS_WEB_DIR` via `path.resolve()`, `resolveStatic()` enforces `fs.realpathSync` containment against symlink traversal outside `web/`, and static console routes answer `HEAD` with headers and no body. `toIcs()` escapes `\r\n` and `\r` alongside `\n` and strips CR/LF control characters from `UID`/`URL`. `src/cli.ts` now fails closed (`exit 1`) on unknown subcommands, unknown flags, missing flag values, unsupported `--lang`, and invalid `--port` values. |
| Verification & safety | Node suite **583 → 590** (`0` failures), Python suite **32/32**, capability flags (`hostAdapter`, `runtimeWrites`, `liveDispatch`) all `false`, `data/grants/*.json` untouched (`AGENTS.md` §3.4). |

## 2026-11-12 (forts. 2) — R9 rollback-rehearsal marker/CLI fix, Issue #6 Gate #4 alerting/freshness/retention, and host-installer fail-closed guard

| Item | State |
|---|---|
| `R9` rollback rehearsal (`rehearse-hel1-rollback.sh`) | `scripts/ops/rehearse-hel1-rollback.sh` previously ignored all CLI arguments (hardcoding `/opt/grants/releases/7027b91-candidate`), emitted `HEL1_ROLLBACK_REHEARSAL=PASS` instead of `ROLLBACK_REHEARSAL_PASS` (so `release-readiness.mjs` `R9` would stay `PENDING` even after saving `docs/evidence/host-rollback.txt`), did not assert `capabilities.hostAdapter === false`, and had zero automated tests. Parameterized `<base-dir> <candidate-dir>` (`--base`/`--candidate`/`--port`/`--local`), aligned the `ROLLBACK_REHEARSAL_PASS` marker with `release-readiness.mjs`, and added end-to-end tests `T-RB-1`–`T-RB-3`. |
| Issue `#6` Gate #4 completion (`pull-grants-age-offhost.py` + `deploy/mattex-offhost-age-pull/`) | Extended `scripts/ops/pull-grants-age-offhost.py` (preserving zero-arg `main([])` compatibility) with shell-free failure/staleness alerting (`--alert-command` / `GRANTS_OFFHOST_ALERT_COMMAND` via `shlex.split` → `alert-sink.cjs` events `offhost_backup_failed` / `offhost_backup_stale`), offline `--check-local-freshness`, and fail-closed `--retain-keep N` (`N >= 7`, dry-run unless `--apply-retention`). Added `grants-hel1-age-offhost-alert@.service`, `grants-hel1-age-offhost-freshness.{service,timer}`, `offhost.env.example`, and `OnFailure=` wiring (`T-HOST-27` + 5 new Python tests). |
| Host installer & container hardening (`deploy/install-host.sh`, `close-blockers-remote.mjs`, `compose.production.yml`) | Fixed three compounding bugs in `deploy/install-host.sh` and `scripts/ops/close-blockers-remote.mjs`: (1) invoking `node scripts/ops/host-preflight.cjs ... --env-file <path>` without `node --` caused Node 22's built-in `--env-file` runtime flag to intercept `<path>` before `host-preflight.cjs` started (`rc=9` when absent or unreadable); (2) surrounding quotes in `GRANTS_SNAPSHOT_DIR` / `GRANTS_RETENTION_APPLY` were not stripped when writing systemd drop-ins (breaking `P-15`); and (3) the post-install `host-preflight.cjs` check ended with `\|\| true` right before `systemctl enable --now`. Added `node --`, quote stripping, stale drop-in cleanup, staged `--root` verification, and fatal post-install preflight enforcement (`T-INSTALL-5`). Added `cap_drop: [ALL]` to `compose.production.yml` and `deploy` / `reports` to `.dockerignore`. |

## 2026-11-12 (forts.) — CI parity for Python & node-roles, SHA-pinned workflows, and node-role handoff alignment

| Item | State |
|---|---|
| CI & supply-chain gaps closed | (1) `.github/workflows/ci.yml` and `npm run verify` previously skipped `scripts/check_node_roles.py` and all 27 Python ops/security tests (`test/test_*.py`), and `scripts/ci-local.sh` had a dead `job_failed=1` assignment on `handoff-pack --check` that silently left `result="PASS"`. Wired both Python checks into `package.json` (`roles:check`, `test:py`, `verify`), `ci.yml`, `ci-local.sh`, and `test/ci-parity.test.mjs` (`T-PARITY-1`, `T-PARITY-5`). (2) SHA-pinned `actions/checkout` and `actions/setup-python` in `.github/workflows/decision-documentation.yml` and added `findUnpinnedWorkflowActions()` to `scripts/lint.mjs` (`T-PARITY-6`). |
| Operator handoff & docs reconciled | Updated `scripts/ops/handoff-pack.mjs` (`docs/RESOLVE-BLOCKERS-GPT.md`, `T-HP-15`, `T-HP-16`) and `docs/BLOCKER-RESOLUTION.md` to reflect permanent `MATTEX → ZBOOK → HEL1` node separation, ZBOOK container hardening (`deploy/zbook-ci-runner.compose.example.yml` + `--require-*` flags), HEL1 rollback evidence (`host-rollback.txt` for `R9`), and MATTEX `age` cutover (`deploy/mattex-offhost-age-pull/`). Reconciled `TASKS.md` and `BLOCKERS.md` through PR `#35` (`59dfb98`) and added Human fact-review sheet `docs/catalog/FRESHNESS-REVIEW-20261112.md` for the 6 closed 2026 calls (`data/grants/*.json` untouched per `AGENTS.md` §3.4). |

## 2026-11-12 — ceremony/readiness seam fixes, off-host puller hardening, and doc reconciliation

| Item | State |
|---|---|
| Context reconciled | `docs/STATUS.md` and `CHANGELOG.md` previously stopped at `2026-10-30`, omitting merged PRs `#28`–`#34` (`2026-11-01`–`2026-11-06`, up to `main` `7836268`): HEL1 rollback rehearsal (`#28`), governance/backup-audit tooling (`#29`), permanent node-role contract `MATTEX → ZBOOK → HEL1` (`#30`, `#31`), Grants recovery decision `DECISION-20261103-001` (`#32`), and staged MATTEX `age` off-host puller + populated `age` restore integration tests (`#33`, `#34`). |
| Ceremony & alert seam fixed | Three connected defects would have caused `npm run blockers:close` to write `docs/evidence/host-alert-proof.txt` without `npm run blockers` accepting it: (1) `backup-run.cjs` (and sibling ops scripts) emitted `ALERT {...}` without `"delivered":true` even when `--alert-command` exited `0`; (2) `close-blockers-remote.mjs` kept only the last line of step output in `detail` and passed `outputs: {}` to `writeEvidence()`, dropping earlier stderr lines; (3) `MARKERS.alert` did not require `"delivered":true`. All ops alert emitters now write `ALERT_DELIVERED {...,"delivered":true}` on sink exit `0`, `runCeremony()` preserves full multi-line `output` and requires `"delivered":true`, and `--runner-user` is validated and switched via `sudo -n -u`. Proven end-to-end by subprocess test `T-CL-9c`. |
| Readiness gates wired (`R3`, `R5`–`R9`) | `scripts/ops/release-readiness.mjs` previously left `branchProtection.required` hardcoded to `[]` (making `R3` impossible to reach `VERIFIED`) and never read `docs/evidence/*` for `R5`–`R9` (making `R6`–`R9` permanently `BLOCKED`). Added `readBranchProtection()` via `github-probe.mjs` and `collectHostEvidence()` for `host-restore-drill.txt`, `host-alert-proof.txt`, `escrow-*.txt`, `host-staging-smoke.txt`, and `host-rollback.txt` (`ROLLBACK_REHEARSAL_PASS`), covered by `T-RR-14` and `T-RR-15`. |
| Issue `#8` & `#6` staged artifacts | Added optional container hardening flags (`--require-memory-limit`, `--require-pids-limit`, `--require-no-new-privs`, `--require-dropped-caps`, `T-RI-8`) to `runner-isolation-check.cjs` + `deploy/zbook-ci-runner.compose.example.yml` for ZBOOK (`BL-014` / `#8`). Completed independent security review of `scripts/ops/pull-grants-age-offhost.py` (`#6` gate 2): bounded control-command stdout (`1 MiB`), `sudo -n --`, ancestor symlink refusal + `O_DIRECTORY \| O_NOFOLLOW` descriptor check, and staged MATTEX systemd user units in `deploy/mattex-offhost-age-pull/`. |
| Parallel CI race fixed | `scripts/check-package-boundary.mjs` previously ran `npm pack --dry-run --json` directly in the live repo root; npm 10 unconditionally executes `"prepare": "npm run build"` (`tsc`) during `npm pack`, truncating/rewriting `lib/**/*.js` in place while sibling `node --test` workers were importing `lib/*` (observed on ZBOOK job `build-test (22, Pacific/Auckland)`). Staging into a private temporary directory before invoking `npm pack --dry-run --json` eliminates the mid-suite rebuild race (`T-PKG-8` verifies `lib/index.js` `mtimeMs` is untouched). |
| Current gates | Blockers remain **0/4 solved** (`BL-003`, `BL-014`, `BL-019`, `BL-020` all require GitHub Admin or ZBOOK/HEL1/MATTEX host execution); `release:readiness --with-verify --with-drill` remains `RELEASE_NO_GO` (`4 verified, 0 unverified, 6 blocked`). Capability flags (`hostAdapter`, `runtimeWrites`, `liveDispatch`) remain `false`. |

## 2026-10-30 (forts. 8) — main went red on a test that measured the neighbours

| Item | State |
|---|---|
| What happened | The post-merge run for #26 failed in **one** job of six (`node20`, Pacific/Auckland) on code that had just been green on all six in the PR run. `main` has been red since. |
| Could not read it | The Actions log is served from `productionresultssa10.blob.core.windows.net`, outside this environment's egress; `gh run view --log` and the artifacts both end in `EOF`, and the check annotation carries only "exit code 1". `gh run rerun` is refused, and `workflow_dispatch` is `403` (the Actions:write gap behind BL-019). |
| How it was found | Reproduced by running six suites concurrently, the way six jobs do: `T-DRILL-3` failed **6/6**, deterministically. |
| Cause | The test counted `grants-restore-drill-*` in the shared `os.tmpdir()` before and after a drill run. Test *files* run in parallel and several run the drill, so the count included neighbours' in-flight workspaces — `3 !== 1` while the drill had cleaned up correctly. The assertion was right; its scope was wrong. |
| Fix | The child gets its own `TMPDIR` and the test asserts that directory is empty. Stricter about this run, indifferent to neighbours. Six concurrent suites: 6/6 green. |
| Guard | `test/test-hygiene.test.mjs`: `T-HYG-1` fails on any test that reads the shared temp root; `T-HYG-2` proves the detector flags the failing shape (and not the isolated one), so the rule cannot rot into a no-op. |
| Lesson recorded | A flaky assertion over a shared global is worse than no assertion — it teaches people to re-run red builds. Also: a red run whose log cannot be read is a diagnosability gap, not just a failing test. |
| Verification | Suite 568 → **570**; `ci-local` 6/6 with identical TAP; lint clean. |
| Safety | Test-only change; nothing executed against any host; `runtimeWrites` still `0`; blockers still **0/4**. |

## 2026-10-30 (forts. 7) — the pack described seven of its eight steps

| Item | State |
|---|---|
| Defect found | The generated step table came from `remoteSteps()`, which is only the SSH half. The ceremony runs an eighth step — the staging smoke — **locally** on MATTEX, and its artifact `host-staging-smoke.txt` is still required for `BL-020`. So the document describing the run omitted the last thing the run does, and the only evidence that step produces. |
| Second defect | The pack said `BL-014`, `BL-019` and `BL-020` are "alla tre stängs av samma kommando". `BL-019` closes on a green `image.yml` run after the docker fix; the ceremony cannot produce that. An operator finishing the ceremony could have reported one blocker more closed than the evidence supports. |
| Fix | `ceremonyPlan()` in `close-blockers-remote.mjs` returns remote **and** local steps in execution order; `buildPack` builds the table from it and adds a `Körs på` column. The `BL-019` exception is stated in the paragraph that made the claim, next to the docker instructions. |
| New tests | `T-HP-13` (every planned step has a row, the local step is labelled, the smoke artifact is named), `T-HP-14` (no "one command closes three" claim; the `image.yml` condition is stated and agrees with the checker). |
| Verification | Suite 566 → **568**; `npm run handoff -- --check` → `HANDOFF_PASS`; lint clean. |
| Safety | Documents and their generator only; nothing executed against any host; `runtimeWrites` still `0`; blockers still **0/4**. |

## 2026-10-30 (forts. 6) — the escrow contract demanded files no command writes

| Item | State |
|---|---|
| Defect found | `npm run blockers` looked for a fixed `escrow-custodian-a.txt` / `escrow-custodian-b.txt` pair, but the ceremony (`blockers:close`) names each file after `--custodian name=…`, and the handoff pack instructs `alice`/`bob`. A **perfect** host ceremony would have written `escrow-alice.txt` / `escrow-bob.txt`, left `BL-020` OPEN with "2 of 5 required evidence files missing", and invited someone to hand-rename evidence to make the check pass. |
| Why no test caught it | Each side's test agreed with itself: the writer test asserted `escrow-alice.txt`, the reader fixture was `escrow-custodian-a.txt`. No test spanned the seam, so both were green. |
| Fix | The reader discovers `escrow-<custodian>.txt` and requires the filename to match the `custodian=` line inside it. Stricter, not looser: one transcript copied to a second filename is named in the report and counts once. `docs/BLOCKER-RESOLUTION.md`, `docs/evidence/README.md` and the generated pack now state the rule. |
| New tests | `T-CL-9b` (writer output → reader, all four blockers SOLVED), `T-BS-8b..8e` (arbitrary names, self-contradicting file, copy under a second name, unrelated files), `T-HP-12` (the pack states the rule the code enforces). |
| Verification | Suite 560 → **566**; `npm run handoff -- --check` → `HANDOFF_PASS`; lint clean. |
| Safety | Documentation and checks only; nothing executed against any host, `runtimeWrites` still `0`, blockers still **0/4**. |

## 2026-10-30 (forts. 5) — handoff generated from the code, drift-gated in CI

| Item | State |
|---|---|
| Request | close every blocker, or write the instructions for an agent that can. Re-verified first: still no key (`~/.ssh` absent), no DNS for `hel1-01`, and `/branches/main/protection` still `403 Resource not accessible by integration`. None of the four is reachable here. |
| **`npm run handoff`** | Generates `docs/RESOLVE-BLOCKERS-GPT.md`: the exact `PUT /protection` call with all six contexts and `enforce_admins=true`, the host ceremony, the evidence contract, the acceptance test and the non-negotiables (never paste a key, never `--enable` before a manual run, never raise `runtimeWrites`). |
| Why generated | A hand-written instruction for another agent has the same defect as every other document here — and a worse one, because the reader cannot see that it disagrees with the code. The contexts, evidence files and step order are pulled from `ci.yml`, the evidence contract and the ceremony itself. |
| Drift gate | `npm run handoff -- --check` fails when the file and the code disagree, and now runs in **both** `ci.yml` and `scripts/ci-local.sh`, so the CI-parity test covers it too. Eleven tests assert the linkage in both directions. |
| Verification | Suite 547 → **558**; `ci-local` 6/6 with 558 tests and identical TAP; lint clean. |
| Safety | Nothing executed against any host or setting; `runtimeWrites` still `0`. |

## 2026-10-30 (forts. 4) — `BL-014` is now closable; the smoke is tested against a real server

| Item | State |
|---|---|
| Gap found | `docs/BLOCKER-RESOLUTION.md` told the operator to record `docs/evidence/runner-isolation.txt` for `BL-014`, but **nothing read that file** — work that could never close anything. Same defect as a marker nothing produces, one level up. |
| **`npm run evidence:runner`** | `scripts/ops/runner-isolation-check.cjs`: the operator declares the expectations (`--expect-user`, `--forbid-port`), the tool verifies not-root / declared identity / no operator keys / no forbidden listener, and emits `RUNNER_ISOLATION_PASS` with the facts. Docker-group membership warns rather than fails — it is root-equivalent *and* the documented `BL-019` fix, so failing would force a choice between two blockers. |
| Cycle proven | Writing a pass marker flips `BL-014` to `SOLVED`; removing it returns `OPEN` with the producing command. Verified by hand, then reverted — the artifact described this sandbox, not the runner, so keeping it would have been false evidence. |
| **Smoke against a real server** | `test/staging-smoke-live.test.mjs`: six tests against a real instance in a child process. The stubs proved the reasoning; only a live socket proves the checks target routes that exist. (First attempt kept the server in-process; `spawnSync` blocked the event loop and every check timed out — recorded because it is a trap.) |
| Result | `BL-014` is now closable by one command that produces evidence the checker reads. `BL-003`, `BL-019`, `BL-020` unchanged and still need a credential or a host. |
| Verification | 16 new tests (6 live smoke, 7 runner isolation, 3 `BL-014` evidence); suite 531 → **547**; lint green. |
| Safety | Nothing executed against any host; `runtimeWrites` still `0`. |

## 2026-10-30 (forts. 3) — the host ceremony is one command; the route is not provisioned here

| Item | State |
|---|---|
| Access checked | `ssh` is installed and outbound TCP works, but there is **no key material** (no `~/.ssh`, no agent, no mounted secret) and `hel1-01` / `hel1-01.mattex` do not resolve, while general DNS works. So `deploy@hel1-01` is not reachable from this sandbox: two things are missing, an address and a key. Neither belongs in a chat message. |
| **`npm run blockers:close`** | The whole host ceremony as one audited command — preflight → install (opt-in) → real backup run → authentication of the newest **real** archive → restore drill → induced failure → staging smoke. Dry run default, stops at the first failure, writes evidence only from captured output. |
| Safety decisions | The induced failure uses an **absent** key path instead of deleting the real key: a recovery capability is not worth a test result. A zero exit without its marker counts as failure, so "the command ran" cannot become "the drill passed". Escrow is consumed from transcripts with the custodian's name checked, and one transcript cannot satisfy two custodians. |
| **`npm run smoke:staging`** | The missing producer of `STAGING_SMOKE_PASS`. Nine HTTP checks incl. fail-closed `/v1/*`; verified against a real local server, not only a stub. |
| Result | Same four blockers, all still open — but closable by one command the moment a route and key exist. |
| Verification | 15 new tests (`T-CL-1..13`, `T-SMOKE-1..2`); suite 516 → **531**; coverage 92.34/81.58/92.10 and lint green. |
| Safety | Nothing executed against any host; no credentials requested or stored; `runtimeWrites` still `0`. |

## 2026-10-30 (forts. 2) — blockers re-checked; one diagnosis was wrong

| Item | State |
|---|---|
| Attempted | Solvability of the four open blockers was tested rather than assumed: branch protection, rulesets, runners, actions dispatch and the image run history were each probed live. |
| **`BL-003` corrected** | It claimed branch protection was "not part of this plan". The responses differ: classic protection → `403 Resource not accessible by integration` (**credential lacks Administration — a repo admin can fix this today, no purchase**); `/rulesets` → `403 Upgrade to GitHub Pro` (that one *is* the plan). The row taught the wrong fix for weeks because the 403 was never read. |
| **`BL-019` re-probe refused** | `gh workflow run image.yml` → `403 Resource not accessible by integration` (no `Actions: write`). The daemon state cannot be re-tested from an agent environment at all, so the blocker is host-or-UI only. Recorded in the row. |
| **`BL-020` made checkable** | Five artifacts under `docs/evidence/` with required markers; `npm run blockers` will not report it solved without them. |
| **`npm run blockers`** | `scripts/ops/blocker-status.mjs`; `SOLVED` / `OPEN` (+ exact next action) / `UNKNOWN` (never a pass); exit 0 only when all solved. `scripts/ops/github-probe.mjs` classifies API failures once, so a 403 can no longer be read as "blocked" without saying which kind. |
| Result | **0 of 4 solved**, and that is the verified answer: none of them is reachable from this environment. What changed is that each now has a verified cause, one command to close it, and a check that flips by itself. |
| Verification | 16 new tests (`T-BP-1..4`, `T-BS-1..12`); suite 500 → **516**; coverage and lint green. |
| Safety | Read-only probing. No settings changed, nothing dispatched, `runtimeWrites` still `0`. |

## 2026-10-30 (forts.) — release readiness is evaluated, not asserted

| Item | State |
|---|---|
| Problem | `docs/RELEASE-PROCESS.md` carries the R1–R10 gate table and a hand-written status line saying which gates are met. That is the same shape as every defect this audit cycle found: a sentence that outlives its evidence. |
| **`npm run release:readiness`** | `scripts/ops/release-readiness.mjs` evaluates each gate against its artifact. `VERIFIED` / `UNVERIFIED` / `BLOCKED`; exit `0` only when every gate is met, `1` = NO-GO, `2` = usage. |
| Design rules | `BLOCKED` (artifact not visible here) is never counted as a pass and never merged into `UNVERIFIED` (artifact visible and not met) — collapsing those two is how a report starts lying. An evaluator that throws is `BLOCKED`. R2 reuses `merge-gate.mjs` rather than re-parsing check runs. R10 rejects a premature `1.0.0` or a tag that outruns the gates. |
| Result on `main` today | `RELEASE_NO_GO — 2 verified (R2, R10), 2 unverified (R1, R5 — need `--with-verify`/`--with-drill`), 6 blocked (R3 plan, R4 `BL-019`, R6–R9 `BL-020`/host)`. With `--with-drill` the restore drill runs and R5 becomes verified: `3 verified, 1 unverified, 6 blocked`. |
| Verification | 13 tests (`T-RR-1..13`), suite **487 → 500**, including the cheap-and-important ones: one unverified gate blocks the release even with nine green, five-of-six required contexts is not "met", and hostile fact objects cannot produce a pass. |
| Safety | Read-only; never tags, never writes. `runtimeWrites` still `0`. |

## 2026-10-30 — units executed, not just read; stale branches retired

| Item | State |
|---|---|
| **Second unit defect fixed** | The retention unit used `${GRANTS_RETENTION_APPLY:+--apply}` inside `/bin/sh -c`. That is POSIX parameter expansion; systemd's parser understands only `$VAR`/`${VAR}`, so whether the destructive flag reached the command was undefined behaviour. All units now exec `node` directly — **zero** shells. Opting in is an explicit `20-apply.conf` drop-in written only when `GRANTS_RETENTION_APPLY` is set, so the installed unit is a dry run by construction. |
| **Units are now executed in tests** | `T-HOST-21..26` parse each `ExecStart` the way systemd does (word-split, then expand, so `${VAR}` stays one argument) and run it against a staged host: the backup produces a verified AES-256-GCM archive; freshness flips to exit 1 with `backup_missing_or_stale` when the manifest is aged 48 h; the installed retention unit with `--keep 1` deletes nothing; an induced failure delivers `backup_failed` into the real sink. |
| Not claimed | The **sandbox** — `ProtectSystem`, `NoNewPrivileges`, user separation — is not exercised by these tests: there is no systemd bus in CI. It stays verified by the parser (`systemd-analyze verify`) and by preflight only. Stated in the runbook rather than implied. |
| **Branch retirement** | `arena/5d56a70e` and `arena/4cf8268a` were fully merged (PR #15 head `ef16198`, PR #17 head `5b16575`, both `MERGED`), archive-tagged as `archive/...-20261030`, and deleted after the tags were verified on the remote. Remote now has exactly `main` and the open PR #12 branch. |
| Method note | The local clone is **shallow** (one commit of history), so `git merge-base`/`rev-list` cannot establish containment here — the shallow boundary produces a false "not an ancestor" and a false "no merge base". Containment was therefore taken from the PR record (merged state + head SHA equal to the branch tip), which is authoritative, instead of from local ancestry. |
| Verification | Suite 481 → **487**, lint clean, coverage gates green. |
| Safety | No force-push, no history rewrite; `runtimeWrites` still `0`; nothing installed or enabled on any host. |

## 2026-10-29 (forts. 3) — `BL-020`: the installation layer exists, and it can be rehearsed

| Item | State |
|---|---|
| Why | `BL-020`'s own text: the scripts were finished and *the installation was never proven*. A runbook section saying "install these units" is not an artifact; it is a paragraph that gets retyped differently on the host and then fails at 02:30. |
| **Units** | `deploy/systemd/`: `grants-backup`, `grants-freshness`, `grants-retention` (service+timer each) and `grants-alert@.service`. No shell in `ExecStart` (the 2026-10-23 quoting class cannot recur); one declared exception, capped by a test. Unprivileged user, `ProtectSystem=strict`, empty capability set. The freshness job cannot read the key by design. |
| **Installer** | `deploy/install-host.sh` — dry run by default, runs the preflight **before** writing, refuses on `FAIL`, and does **not** enable timers on `--apply` (an enabled timer with no key is the appearance of a backup). |
| **Preflight** | `scripts/ops/host-preflight.cjs` — 16 checks incl. the two that have actually been wrong: key length/mode/placeholder, and whether `$GRANTS_ALERT_COMMAND` exists and is executable. `--root` rehearses the whole checklist against a synthetic layout. |
| **Sink** | `scripts/ops/alert-sink.cjs` — validates, recursively redacts secret-looking values, appends 0600 JSONL, forwards above a severity floor without losing the local record. Replaces the runbook's two-line "anything works" fragment, which is why no sink was ever installed. |
| **Escrow** | `scripts/ops/escrow-verify.cjs` — a custodian's copy must actually decrypt an archive produced by the primary key. Existence is not escrow. |
| Defect found by verification | `systemd-analyze verify` showed `ReadWritePaths=${GRANTS_SNAPSHOT_DIR}` is ignored by systemd (no variable expansion in path directives), which under `ProtectSystem=strict` would have made every backup fail with `EROFS`. Fixed with literal defaults + installer-generated drop-ins, and pinned by `T-HOST-17`/`T-HOST-18`/preflight `P-15`. |
| Verification | 37 new tests (unit-file invariants, preflight failure modes against a fixture host, sink contract, escrow with real AES-256-GCM archives, installer sequencing). Suite 444 → **481**; coverage gates green. |
| Not done | Everything that needs the host: install, one manual run, a real alert reaching a destination, two-custodian escrow, and `RESTORE_DRILL_PASS` from HEL1. `BL-020` remains open for that reason. |
| Safety | No production contact, no timers enabled anywhere, `runtimeWrites` still `0`. |

## 2026-10-29 (forts. 2) — `BL-003` resolved locally: merges are gated by evidence

| Item | State |
|---|---|
| Trigger | Human direction: branch protection is unavailable on this plan — *"resolve this locally"*. Confirmed: `/branches/main/protection` returns 403, and PR #11 was merged 91 s after its CI failed. |
| **Merge gate** | `scripts/ops/merge-gate.mjs` (`npm run gate -- --pr N [--merge]`) reads the matrix **out of `ci.yml`** and requires all six `build-test (node, tz)` contexts to be `success` on the PR's current head commit. `PASS` / `FAIL` / `BLOCKED` with exit 0/1/2. |
| **Push guard** | `scripts/ops/push-guard.mjs` + `scripts/githooks/pre-push` refuse direct pushes to `main`, including the renamed-ref and deletion forms; `npm run hooks:install` installs it. |
| Verification | 21 tests (`T-MG-1..13`, `T-PG-1..8`). Live against the API: merged PR #14 → `BLOCKED`; `main` mid-run → `FAIL` naming the two unfinished jobs; `3820837` → `PASS` 6/6. Hook executed against `refs/heads/main` → `PUSH_GUARD_REFUSED`, exit 1. |
| Honest limit | It cannot stop a web-UI merge, a `--no-verify` push, a clone without the hook, or an admin force-push. Only server-side branch protection does that; it is a plan limitation, not a code defect. Documented in `docs/MERGE-GATE.md`. |
| Blocker | `BL-003` → **MITIGATED LOCALLY — server half OPEN (plan limitation)**. |

## 2026-10-29 (forts.) — local/CI parity restored, retention added, branches retired

| Item | State |
|---|---|
| Branch / base | `arena/5d56a70e-salesos-grants`, based on `main` @ `68d666d` (the PR #13 merge). |
| **Self-inflicted drift found and fixed** | `scripts/ci-local.sh` duplicates the step list, so the restore-drill and package-boundary steps added to `ci.yml` were silently missing locally — a local PASS would no longer have meant what the script claims. Both steps added; the packaging rule is now one implementation (`scripts/check-package-boundary.mjs`) called from CI and locally, rather than two copies. |
| Verification | `scripts/ci-local.sh`: **6/6 PASS, 417 tests, identical TAP** across Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland. `npm test` 417 pass. Lint/typecheck/audit/coverage green. GitHub Actions run `40918754551` (head `ae63a48`) **6/6 success**. |
| **The drift cannot silently return** | `test/ci-parity.test.mjs` (T-PARITY-1..5) fails when a CI step has no local equivalent or vice versa, when the Node 22/UTC gating of coverage or the drill diverges, when the push trigger is widened back to any-branch, or when a step is made allow-failure. A documented invariant with no check is a wish — the previous header comment claimed exactly this and it was false, so it is now executable. |
| Negative control | Reverting the package-boundary step in `ci-local.sh` makes T-PARITY fail and name the missing step; restoring it passes. The guard was tested against the failure it exists to catch, not only against a green tree. |
| **Retention** | `scripts/ops/backup-retention.cjs` closes the gap the runbook left to the operator: dry-run by default, `--apply` required, never deletes the newest snapshot, never deletes an archive whose bytes no longer match the manifest (it is evidence), refuses unmanaged directories and corrupt manifests, and leaves partial files alone. |
| **Branch retirement (`G-T13`)** | 16 remote refs → 3 (`main`, the open PR #12 branch, this branch). All 15 retired refs are archive-tagged and the tags were verified on the remote *before* deletion. The one branch with unique content was harvested byte-identically (SHA-256 checked) into `reports/.../harvested/` first. PR #12 was not touched. |
| Not verified | Unchanged: image build (`BL-019`), host installation of timers/alerts/escrow (`BL-020`), required checks (`BL-003`). |
| Safety | No forced git operation, no history rewrite. `runtimeWrites` stays `0`. |

## 2026-10-29 — recovery hardening delivered (audit `G-T04`–`G-T08`)

| Item | State |
|---|---|
| Branch / base | `arena/445c46b3-salesos-grants`, based on `main` @ `5fa6d1f`. No branch switch, no force-push, no rebase; history re-applied on top of the remote tip instead. |
| Why | The 2026-10-29 audit found production **NO-GO**: no proven restore of populated data, no backup alerting, no key escrow (issue #6's timer failure was silent, and earlier "PASS" runs held 118-byte archives with zero state). |
| **Repair** | `scripts/ops/remote-enumeration.cjs` replaces the source-less SSH/`find` enumeration with NUL-delimited parsing plus strict per-name validation. The incident signature (`…tar.gzgrants-runtime-…tar.gz`) is a **failing test first**, then rejected. |
| **Operated path** | `backup-run.cjs` creates *and verifies* an encrypted snapshot, writes a manifest (counts, bytes, SHA-256, createdAt), refuses a placeholder key and never overwrites. `verify-remote.cjs` proves a remote list is authentic, unaltered and populated. `freshness-check.cjs` fails on stale/missing/corrupt/future-dated. Every failure path emits a structured `ALERT` event on stderr and to `--alert-command`. |
| **Restore proof** | `restore-drill.cjs`: populated synthetic runtime → snapshot → verify → restore into a new directory → identical counts for all four collections and identical bytes, plus negative controls (tampered ciphertext, wrong key, dropped record detected, no plaintext, no overwrite, empty runtime refused). `RESTORE_DRILL_PASS`, 15/15 checks. |
| **Container** | New separate `image.yml` (build, non-root assert, no secrets in history, no `test/`/`docs/`/`src/` in the runtime layer, probes, auth, and a **fail-closed** assertion that the image refuses to start without the public controls). Kept out of `ci.yml` so the six `build-test` contexts are unchanged. `compose.production.yml` now healthchecks `/health/ready` and sets `no-new-privileges`. |
| Verification | `npm test` **393 pass / 0 fail** (was 348); lint/typecheck/`npm audit`/`openapi:check` green; coverage 94.7/83.6/94.2 against gates 90/80/90. |
| Not verified | Image build: runner `grants-zbook-isolated-02` has the docker CLI but **no daemon access** (run `40859652175`) → `BL-019`. No timer, alert sink, escrow or host drill yet → `BL-020`. Nothing was deployed and no live state was touched. |
| Safety | `runtimeWrites`, `liveDispatch` and `hostAdapter` remain `0` by default; the drill uses synthetic data only and never touches a real runtime. |


> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-11

## 2026-10-10–11 — standalone scope decision and CI runner selection

| Item | State |
|---|---|
| Branch | `arena/1b208969-salesos-grants`; no branch switch or destructive operation. |
| Human decision | HD-014 was DECIDED on 2026-10-10: restricted standalone sidecar, local persistent JSON volume, shared API key from the host secret store for trusted operators; no CRM writes, per-user identity/RBAC, tenant model or live dispatch. T-014/T-032 real-send deployment are deferred. |
| Scope | No auth, database or SalesOS integration was invented. The existing host adapter remains disabled. Runtime data may be sensitive; operator-owned off-host backup/restore is required before real operational use. |
| CI | Human approved existing isolated/ephemeral labels `self-hosted, linux, x64`; `.github/workflows/ci.yml` now targets them. Runner inventory API returns 403, so availability is unverified until a hosted run. Historical run `37674536995` failed before steps with the billing/spending-limit annotation. BL-014/BL-003 remain open pending a green run and required-check setup; branch protection is unchanged. |
| Verification | `npm run verify` — 336/336 tests, lint/typecheck/build green, `npm audit` 0 vulnerabilities; `npm run openapi:check` in sync (30 paths); local Node 20/22 × UTC/Stockholm/Auckland matrix 6/6 with matching TAP and coverage on Node 22/UTC; `git diff --check` clean. `scripts/ci-local.sh` now isolates each Node path, verifies its runtime major, and matches CI's coverage step. No hosted run has yet verified runner availability. |
| Not verified | Actual DNS/TLS/proxy deployment, off-host backup/restore, self-hosted runner provisioning, or production traffic. |

## 2026-09-28 (forts. 3) — brand the console with the design package (UX-002 / C-6)

| Item | State |
|---|---|
| Branch / base | `arena/01a0e8cf-salesos-grants`. No branch switch, no destructive git command. |
| Decision | Human instructed: build the frontend using the design package in the repo (`branding/`). That resolves the open UX-002 / C-6 design decision — the brand package wins over the old pine/gold editorial look. |
| **Restyle in place** | `web/styles.css` rewritten to implement `branding/BRAND_GUIDE.md` + `tokens/brand-tokens.json`: a compact premium B2B shell — Ink/Graphite/Slate surfaces, Mist text, accent `#FFC857` for the selected nav item and key actions, `#7C9CFF` for secondary/links, healthy/warning/critical status semantics, Inter + JetBrains Mono. Every class name the console renders is preserved, so it is a pure look change — no markup contract moved. |
| Assets / markup | Brand mark (`web/assets/mark.svg`), favicon (`favicon.ico`) and touch icon added from `branding/`; `web/index.html` now loads Inter + JetBrains Mono from Google Fonts (already allowed by the CSP `style-src`/`font-src`), uses the brand favicon, and the shared cache-bust `?v=` moved 5 → 6. `web/app.js` changed minimally: sidebar mark + the completeness ring recoloured to brand tokens (SVG presentation attributes, not inline styles). |
| Invariants held | `test/console-style-policy.test.mjs` (no inline style/handler, single strict `style-src`, every rendered class defined, all width buckets, shared version ≥ 4), `test/console-a11y.test.mjs` (skip link, `main#main`, labelled nav, `aria-current`, `aria-pressed`, live region, focus restoration) and `test/console-auth.test.mjs` all green — the restyle changed no behaviour. |
| Full check | `npm test` **335 pass / 0 fail / 0 skipped** under `TZ=UTC` and `TZ=Pacific/Auckland`; lint PASS (242 tracked files), typecheck PASS, `npm run coverage` PASS (95.39 / 86.19 / 93.47), `npm run openapi:check` in sync (30 paths). Live preview on `0.0.0.0:3000` with the public-exposure guard satisfied (demo key + matching HTTPS origin/CORS + `block-private`): page, `styles.css?v=6`, `mark.svg`, `favicon.ico`, `icon-256.png` all 200; `/health` reports the configured origin. |
| Not done here | No shared platform component library was introduced (none exists in this repo); the console stays a standalone zero-build SPA that mirrors the brand component language. Docker image build (no container runtime) and external BL-003/BL-014 unchanged. |

## 2026-09-28 (forts. 2) — serve OpenAPI at `/v1/openapi.json` (C-1 follow-up)

| Item | State |
|---|---|
| Branch / base | `arena/01a0e8cf-salesos-grants`, based on `main` @ `8df0519`. No branch switch, no destructive git command. |
| Baseline | Full `verify` green on entry: **333 pass / 0 fail**, lint PASS, typecheck PASS, `npm audit` 0 vulns, coverage 95.39/86.32/93.85, `openapi:check` in sync (29 paths). This is a completeness/hardening pass, not a rescue. |
| **C-1 follow-up** | The generated OpenAPI document is now also served by the running service at `GET /v1/openapi.json`. The spec-building logic moved out of `scripts/openapi.mjs` into `src/api/openapi.ts` (`buildOpenApiSpec()`), so the build script and the live endpoint are the **same** implementation — no parallel generator. The endpoint is key-protected like the rest of `/v1`, built once per process (static), and available from an installed package where `docs/` is not shipped. Route added to `src/api/routes.ts` so the bidirectional table↔dispatcher test still holds; `docs/openapi.json` regenerated (29 → 30 paths). |
| Anti-drift proof | New `test/api.test.mjs` cases assert the served document is byte-for-byte identical to `docs/openapi.json` and that it follows the `x-api-key` rule (401 without key, 200 with). Output of the refactored generator is unchanged except the one new path. |
| Full check | `npm test` **335 pass / 0 fail / 0 skipped** under `TZ=UTC` and `TZ=Pacific/Auckland`; lint PASS (241 files scanned), typecheck PASS, `npm audit --audit-level=high` 0 vulnerabilities, `npm run coverage` PASS (95.29/86.03/93.47 global; new `openapi.js` 95.09/80.95/81.25), `npm run openapi:check` in sync (30 paths). Live smoke on `127.0.0.1:3111`: `/v1/openapi.json` → 200 with CSP + `x-request-id`, semantically identical to the committed file; graceful SIGTERM drain. |
| Not done here | Response schemas generated from `types.ts` (the remaining C-1 extension), Docker image build (no container runtime), and the external **BL-003/BL-014** GitHub Actions billing blocker. No grant facts, schema, migration or secret changed. |

## 2026-09-28 (forts.) — generated OpenAPI spec (C-1 / DOC-002)

| Item | State |
|---|---|
| **Route table** | New `src/api/routes.ts`: a declarative description of the HTTP surface (39 operations, 29 paths) — method, path, tag, summary, auth, query/path parameters, request body and status codes. It documents the transport contract and deliberately does not restate response payload fields; copying those from `types.ts` by hand would recreate the drift problem one level down. |
| **Generator** | `scripts/openapi.mjs` projects the table into `docs/openapi.json` (OpenAPI 3.1). `npm run openapi` writes it, `npm run openapi:check` fails when the committed file is stale. Route-specific status descriptions win over the generic ones; `/v1` operations carry the `x-api-key` scheme and the probes carry none. |
| **Anti-drift** | `test/openapi.test.mjs` (10 tests) parses the route guards out of `src/api/server.ts` and compares them with the table **in both directions** — an implemented route with no entry fails, a documented route that no longer exists fails — plus a guard against the extractor silently matching nothing, the `--check` sync test, unique operationIds, security placement, common-failure coverage and path-parameter declarations. Mutation-checked: removing `GET /v1/aid` from the table fails 2 tests. |
| Full check | `npm run verify` green: **333 pass / 0 fail**, lint PASS, typecheck PASS, `npm audit` 0 vulnerabilities. `scripts/ci-local.sh --no-install` 6/6 PASS. |
| Not done here | Serving the spec at `/v1/openapi.json` and generating response schemas from `types.ts` — both noted in the plan as follow-ups. |

## 2026-09-28 — quality pass: coverage gate, supply chain, API split, console a11y (Arena session)

| Item | State |
|---|---|
| Branch / base | `arena/01a0e261-salesos-grants`. No branch switch, no destructive git command. |
| Plan | Executed the agent-executable FAS B queue in `docs/DEVELOPMENT-PLAN.md`: B-1, B-3, B-2, B-5. B-4 (async persistence I/O) deliberately not started — no measurement shows a problem. |
| **B-1 coverage gate** | New `npm run coverage` (Node ≥ 22, thresholds 90 lines / 80 branches / 90 functions, `test/**` excluded). Actual: **95.21 / 86.33 / 93.76**. Negative control at `--test-coverage-lines=99` exits 1. Runs in CI on the Node 22 + UTC leg only, because `--test-coverage-*` requires Node 22. |
| **B-3 supply chain** | `actions/checkout` and `actions/setup-node` SHA-pinned (`11d5960a…`, `49933ea5…`, both v4) with a rationale comment. `scripts/lint.mjs` gained a secret scan over all tracked files (AWS keys, private-key blocks, hardcoded credential assignments); verified with a planted `AKIA…` literal, which failed the lint, then removed. |
| **B-2 API split** | `src/api/server.ts` 1409 → 868 lines with no behaviour change: `config.ts` (server options, public host/origin, HSTS, unsafe-public-exposure gate), `http.ts` (logging, request-id, CORS/CSP, body reading, parsing, rate limiter), `catalog-source.ts` (catalog hot reload). `server.ts` re-exports every previously public name, so `src/index.ts` and all test imports are unchanged. New `test/api-internals.test.mjs` (7 tests) covers the rate-limit window, FIFO bucket eviction and catalog degradation/recovery on broken JSON — behaviours previously reachable only through a live server. |
| **B-5 console a11y** | `render()` replaced the whole body and dropped keyboard focus on every toast, filter and save. Focus is now restored to the same control across a re-render and moved to `<main id="main" tabindex="-1">` on a view change; plus a skip link, `<nav aria-label>` instead of `<aside>`, `aria-current="page"`, `aria-pressed` on the language toggle, `aria-label` on the company selector, a permanent `role="status" aria-live="polite"` toast region and a visible `:focus-visible` ring. 8 invariants in `test/console-a11y.test.mjs`. |
| Test-invariant fix | `test/console-style-policy.test.mjs` hardcoded `src/api/server.ts`; it now scans `src/api/*.ts` and requires exactly one `style-src` directive — strictly stronger, and refactor-proof. |
| Full check | `npm test` **323 pass / 0 fail / 0 skipped**, typecheck PASS, lint PASS (229 tracked files scanned), `npm audit --audit-level=high` 0 vulnerabilities, `npm run coverage` PASS, `scripts/ci-local.sh --no-install` **6/6 PASS** (Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland) with 323 tests and identical TAP per job. |
| Not done here | Docker image build (no container runtime), **BL-003/BL-014** (GitHub Actions billing, branch protection), FAS A items which are decision/infra-gated, and B-4. |

## 2026-09-27 — defect pass: dispatch resilience, CLI boundary, console error surfacing (Arena session)

| Item | State |
|---|---|
| Branch / base | `arena/01a0e261-salesos-grants`, based on `main` @ `42d684a`. No branch switch, no destructive git command. |
| Baseline | `npm run lint` / `typecheck` / `npm audit --audit-level=high` / `npm test` all green on entry: **296 pass / 0 fail**. The work below is defect repair, not rescue. |
| **Webhook dispatch retry** | `fireDispatch()` wrapped its whole attempt loop in one `try/catch`, so a *transport* failure (ECONNRESET, DNS blip, per-attempt timeout) ended the send after a single attempt while an HTTP 503 got three — the reminder was then lost until the next run. Retries now cover thrown errors inside the same bounded budget (3 attempts, 0/50/150 ms backoff, 5 s per attempt) and the last error is reported. Two tests in `test/dispatch.test.mjs`. |
| **Metrics coverage** | The `res.on('finish')` hook was registered *after* the OPTIONS branch and the URL parse, so preflights, rejected request targets and rate-limited calls finished unmeasured — the snapshot under-reported exactly the traffic an operator inspects. Registered before any early return, with the route label refined once the URL parses. Test in `test/metrics.test.mjs`. |
| **Console error surfacing** | Every mutating interaction (track, delete, status, checklist, requested amount, profile save) awaited `api(...)` inside a bare `async` DOM listener: a 400/500 rejected into an unhandled promise, nothing rendered, and the action looked successful. `guard()` in `web/app.js` now reports the server message through the toast. New `test/console-error-handling.test.mjs`; mutation-checked (removing the wrapper fails 3 tests). |
| **CLI profile boundary** | `match`/`draft`/`briefing`/`strategy` did `JSON.parse(fs.readFileSync(pos[0]))`: a missing argument printed a TypeError stack, a missing file an ENOENT stack, and an out-of-shape profile (`"employees": "8"`) was accepted and silently degraded every rule to `needs-review`. They now use the shared validator (`requireProfileIdentity`, `src/profile.ts`) — the same boundary as `POST /v1/match` — and `main()` has one top-level handler that prints one actionable line and exits 1. Four tests in `test/cli.test.mjs`. |
| **Graceful shutdown** | The SIGTERM path now calls `server.closeIdleConnections()` before waiting, so idle keep-alive sockets do not pause a rolling deploy. Covered by a keep-alive shutdown test (exit 0, well inside the force path). |
| Duplication removed | The console DOM/fetch harness lived inside `test/console-auth.test.mjs`; it is now `test/helpers/console-harness.mjs` and is shared with the new suite instead of being copied. |
| Docs / config | README updated for dispatch retry semantics, metrics coverage, CLI validation and console error handling. `.env.example` gained `SALESOS_GRANTS_PUBLIC_HOST` (used by the server, previously only in the README). |
| Full check | `npm run verify` (lint + typecheck + audit + test) green: **308 pass / 0 fail / 0 skipped**, `npm audit` 0 vulnerabilities. `scripts/ci-local.sh --no-install` **6/6 PASS** (Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland), identical TAP in every job. Live smoke on `127.0.0.1:3311`: health/live/ready, stats, grants, contract, metrics, company write + validation 400, match, draft, report, ICS, capability-guarded live dispatch 403, console 200 with CSP and `x-request-id`. |
| Not done here | Docker image build (no container runtime in this environment) and the external **BL-003/BL-014** GitHub Actions billing blocker. No grant facts, schema, migration or secret changed. |

## 2026-09-27 — defect pass: dispatch resilience, CLI boundary, console error surfacing (Arena session)

| Item | State |
|---|---|
| Branch / base | `arena/01a0e261-salesos-grants`, based on `main` @ `42d684a`. No branch switch, no destructive git command. |
| Baseline | `npm run lint` / `typecheck` / `npm audit --audit-level=high` / `npm test` all green on entry: **296 pass / 0 fail**. The work below is defect repair, not rescue. |
| **Webhook dispatch retry** | `fireDispatch()` wrapped its whole attempt loop in one `try/catch`, so a *transport* failure (ECONNRESET, DNS blip, per-attempt timeout) ended the send after a single attempt while an HTTP 503 got three — the reminder was then lost until the next run. Retries now cover thrown errors inside the same bounded budget (3 attempts, 0/50/150 ms backoff, 5 s per attempt) and the last error is reported. Two tests in `test/dispatch.test.mjs`. |
| **Metrics coverage** | The `res.on('finish')` hook was registered *after* the OPTIONS branch and the URL parse, so preflights, rejected request targets and rate-limited calls finished unmeasured — the snapshot under-reported exactly the traffic an operator inspects. Registered before any early return, with the route label refined once the URL parses. Test in `test/metrics.test.mjs`. |
| **Console error surfacing** | Every mutating interaction (track, delete, status, checklist, requested amount, profile save) awaited `api(...)` inside a bare `async` DOM listener: a 400/500 rejected into an unhandled promise, nothing rendered, and the action looked successful. `guard()` in `web/app.js` now reports the server message through the toast. New `test/console-error-handling.test.mjs`; mutation-checked (removing the wrapper fails 3 tests). |
| **CLI profile boundary** | `match`/`draft`/`briefing`/`strategy` did `JSON.parse(fs.readFileSync(pos[0]))`: a missing argument printed a TypeError stack, a missing file an ENOENT stack, and an out-of-shape profile (`"employees": "8"`) was accepted and silently degraded every rule to `needs-review`. They now use the shared validator (`requireProfileIdentity`, `src/profile.ts`) — the same boundary as `POST /v1/match` — and `main()` has one top-level handler that prints one actionable line and exits 1. Four tests in `test/cli.test.mjs`. |
| **Graceful shutdown** | The SIGTERM path now calls `server.closeIdleConnections()` before waiting, so idle keep-alive sockets do not pause a rolling deploy. Covered by a keep-alive shutdown test (exit 0, well inside the force path). |
| Duplication removed | The console DOM/fetch harness lived inside `test/console-auth.test.mjs`; it is now `test/helpers/console-harness.mjs` and is shared with the new suite instead of being copied. |
| Docs / config | README updated for dispatch retry semantics, metrics coverage, CLI validation and console error handling. `.env.example` gained `SALESOS_GRANTS_PUBLIC_HOST` (used by the server, previously only in the README). |
| Full check | `npm run verify` (lint + typecheck + audit + test) green: **308 pass / 0 fail / 0 skipped**, `npm audit` 0 vulnerabilities. `scripts/ci-local.sh --no-install` **6/6 PASS** (Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland), identical TAP in every job. Live smoke on `127.0.0.1:3311`: health/live/ready, stats, grants, contract, metrics, company write + validation 400, match, draft, report, ICS, capability-guarded live dispatch 403, console 200 with CSP and `x-request-id`. |
| Not done here | Docker image build (no container runtime in this environment) and the external **BL-003/BL-014** GitHub Actions billing blocker. No grant facts, schema, migration or secret changed. |

## 2026-09-23 — production-hardening continuation (Arena session)

| Item | State |
|---|---|
| Branch / base | `arena/01a0d02d-salesos-grants`, based at `a2586f6` before this working-tree change. No branch switch or destructive restore was used. |
| Scope implemented | Production checks now cover bounded/strict API mutation payloads, complete webhook URL parsing, invalid timestamp rejection, liveness/readiness probes, public-exposure fail-closed startup, same-origin/CSP header safety, static streaming without wildcard CORS, in-process dispatch serialization/idempotency reread, company-scoped outcome calibration with API/CLI parity, deterministic seed-company integrity checks including CLI verification, request/body/keep-alive bounds, source-address rate limiting, graceful CLI shutdown, catalog root/parse diagnostics, stronger profile persistence validation, direct library persistence-mutation validation, private runtime directory/file permissions, guarded OpenCode transport timeout/retry/response validation, Docker/non-root deployment artifacts, and lint/typecheck/audit gates. |
| Console | Hydration responses are generation-guarded so navigation/company changes cannot be overwritten by stale requests; asset cache-busting is `v=5`. |
| Verification | `npm run verify`: **296 tests pass / 0 fail / 0 skipped**, including `npm audit` with 0 vulnerabilities; CI-equivalent local matrix: Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland, **6/6 PASS** with 296 tests/job and identical TAP results; `git diff --check` clean. Docker smoke/build was not run because Docker is unavailable in the environment. |
| Hosted CI | PR #20 hosted CI runs for the final pushed heads create all six matrix jobs but execute **zero steps** and fail at runner launch. This is an external billing/runner blocker, not a repository test failure; GitGuardian passed on the latest completed security check. |
| Remaining production boundary | The repository still has no external identity provider, per-user RBAC, tenant/ownership model, production database/backup, scheduler/worker/queue, proxy/TLS/DNS/IaC, durable centralized observability, or real CRM/host wiring. The shared API key remains deployment authentication, not tenant isolation; live dispatch stays capability-gated and public startup requires explicit egress controls. These require host/infra/Human decisions and are not invented here. |
| Tree / delivery | Commit `9c8d786` contains the calibration-parity hardening on top of the prior persistence/security commits; pushed to `origin/arena/01a0d02d-salesos-grants`. PR #20 is open against `main`; the working tree is clean after the status update. |

## 2026-09-17 — T-051 host adapter boundary + capability flags (HD-014 DECIDED)

| Item | State |
|---|---|
| Branch / base | `arena/01a0acb2-salesos-grants`, based on `main` @ `18864cf` ("docs: HD-014 DECIDED (B)"). Working tree clean at session start; **no other repository or checkout is reachable from this environment** (one repo, one worktree), so the `salesos` Wave 2 / PR #322 and `property-ai` lanes in the ecosystem brief could not be inspected from here. |
| Push / PR | **PR #17 MERGED** on Human instruction 2026-09-18T03:42:51Z as merge commit `8378017` (`main` = `8378017`). Merge commit (not squash) on purpose: the branch keeps an ancestor in `main`, so it is not squash-orphaned (BL-018) and stays usable for follow-up work. Earlier state: pushed to `origin/arena/01a0acb2-salesos-grants`; **PR #17** opened against `main` for Human merge review — `main` untouched at `18864cf`, no auto-merge, no force-push. |
| Console style policy | T-054 (**merged** `8378017`): `style-src` no longer needs `'unsafe-inline'` — the 19 inline `style` attributes and the inline style block moved to classes in `web/styles.css` (utilities + 21 width buckets, `widthClass()` in the console). Source invariants in `test/console-style-policy.test.mjs` (no style attribute/block/handler under `web/`, every rendered class defined, buckets complete, shared `?v=`). Evidence: `docs/integration/T-054.md`. |
| Console access key | T-053 (**merged** `8378017`): a key-protected deployment now shows an unlock view instead of 401-ing every call into a misleading empty state; key in `sessionStorage` by default / disk on consent / memory fallback; sent as `x-api-key` on every request and never in a URL; report+calendar downloads go through `fetch`+blob; lock control; `/health.apiKeyRequired`. A shared deployment secret, **not** per-user auth. Evidence: `docs/integration/T-053.md`. |
| Public host (`grants.salesos.se`) | T-052 (**merged** `8378017`): every response carries one CSP + companion headers, derived from the console's real needs (`connect-src 'self' https://grants.salesos.se`); new `SALESOS_GRANTS_PUBLIC_HOST`/`_PUBLIC_ORIGIN`/`_FRAME_ANCESTORS`/`_HSTS`; `/health.publicOrigin`. **Fixed:** a malformed `Host` header crashed the process (measured: exit code 1, hung client) — now answered with the process alive; `/%zz` 500 → 404. Runbook: `docs/deployment/public-host-grants-salesos-se.v1.md`; infra-side DNS/TLS/proxy still agent-infra's lane (HD-017). |
| Outbound webhook IP policy | T-032b/T-057 ships inert (default `off`): `SALESOS_GRANTS_WEBHOOK_IP_POLICY` denies subscriptions and dispatch sends whose host resolves into loopback/RFC1918/link-local (incl. metadata)/CGNAT/ULA/multicast/reserved ranges; approved non-allowlisted sends pin Node's connection to the checked address and do not follow redirects. `SALESOS_GRANTS_WEBHOOK_HOSTS` is the explicit internal-host exception (also no redirects). Reported in `/health`; evidence: `docs/integration/T-057.md`. |
| Full check | T-057 verification (2026-09-21): `npm ci` clean (dev deps only) + `tsc` build clean; `npm test` **283 pass / 0 fail / 0 skipped**. CI-equivalent `scripts/ci-local.sh --no-install --strict-skip` is **6/6 PASS** under Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland, with identical TAP output in every job. |
| **Why this task** | HD-014 was **DECIDED 2026-09-16 (option B)** with explicit reservations: `SALESOS_GRANTS_*_ENABLED` flags OFF by default, "feature-flag infrastructure not yet present in repo — must be reserved/created before implementation", and the decision's own design doc §9 names the next task: *"SalesOS host adapter boundary — add a small adapter interface and tests around stateless `CompanyProfile` input"*. That is executable **without** the host, without a migration and without another repository, so it is the next valid lane from the current repository state. |
| **T-051 (P2) — contract** | `src/host/contract.ts`: `salesos-grants.host-adapter` v1.0.0, six operations (match/draft/reminders/completeness/aid/strategy), data boundary (inbound/outbound/never-crosses), guarantees, rejected patterns, error codes, a **deterministic SHA-256 digest** over a canonical descriptor (no timestamps/counts) and a `major.minor.patch` compatibility rule (same major, host minor ≤ service minor). Exposed as a library export and `GET /v1/contract`. |
| **T-051 — adapter port** | `src/host/adapter.ts`: stateless `SalesOSGrantEnginePort`. It never reads `data/runtime/state.json`, never writes, never infers a missing fact, and takes host-owned `applications`/`weights` instead of learning them locally. **Parity test:** `adapter.match()` deep-equals `POST /v1/match?now=…` for the same input, so a host can switch between option A (in-process) and option B (sidecar) with no behavioural change. **Statelessness test:** the port keeps working while the local runtime store is corrupt — and the API still 500s, proving the difference is real. |
| **T-051 — capability flags** | `src/capabilities.ts`: the reserved mechanism, and the only one in the repo. `SALESOS_GRANTS_HOST_ADAPTER_ENABLED`, `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED`, `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED` — **all OFF by default**. Strict parsing (`1/true/yes` enable; empty, `0/false/no` and anything unrecognised stay off), fail-closed with an error that names the exact variable, and `/health` reports the effective state plus any invalid value. |
| **T-051/T-056 — side-effect guards** | In host mode the local demo write surface (`/v1/companies*`, `/v1/applications*`, `/v1/webhooks*`) answers **403 `CAPABILITY_DISABLED`** unless `…RUNTIME_WRITES_ENABLED=1`. In **every** mode, `POST /v1/reminders/dispatch {dryRun:false}` needs `…LIVE_DISPATCH_ENABLED=1`; previews and reads stay available. Standalone local writes remain unchanged, but standalone real dispatch is now deliberately explicit. Evidence: `docs/integration/T-056.md`. |
| **T-051 — discovery** | `node lib/cli.js host-contract [--verify] [--json]`: prints the contract, digest and effective flags; `--verify` runs the post-install assertion (digest stable, version guard, catalog, adapter determinism — the adapter check is a reported **SKIP** when the flag is off, never a failure). |
| Mutation checks | Removing the write guard fails 3 capability tests; making any non-empty flag value enable fails 5 tests. Both guards are real, not tautologies. |
| Live verification | Standalone server on `127.0.0.1:3111`: `/` 200 + `app.js` 200, `/health` 200 (`hostMode:false`, all flags false, no invalid values), `/v1/stats` 22 grants, `POST /v1/match` 22 matches + 3 follow-up questions, `/v1/orchestrate` 200, `/v1/freshness` 200, `/v1/contract` 200, `/v1/reminders?days=abc` 400, `POST /v1/companies` 201. Host-mode probe: writes and real dispatch 403 with `code`/`envVar`, preview 200, match 200. |
| Migration / data | **None.** No `data/grants/**` change, no schema change, no runtime-state version bump, no new secret. The reserved migration slot stays unused. |
| Decisions / blockers | HD-014 now has its reserved mechanism and contract in place, but **live wiring still requires `INFRA-TARGET-HOST-VERIFY-001`** (agent-infra) and a PR-approved review; T-032 (webhook DNS/IP policy) and T-014 remain gated on that, not on more module code. **BL-014/BL-003** (broken GitHub Actions) remain external. |
| Register reconciliation | `T-050` read `IN_PROGRESS` while **PR #15 was already merged** (2026-09-16T21:26:58Z, `f8f81c3`); corrected to `DONE` on GitHub evidence. Verified with `gh pr list --state all` and `git ls-remote --heads origin` (the earlier `git fetch` refspec only mirrored `main`). No T-050 file was touched (AGENTS.md §3.1); the `src/index.ts` edit here is a pure append. |
| ✓ Merge-integrity reconciliation (**BL-018 closed**) | The two historical squash-orphan refs — `arena/01a0a9fb-salesos-grants` and `task/T-050-opencode-go-client` — are absent from `git ls-remote --heads origin` as of 2026-09-21, so they can no longer be accidentally merged. Their PR content was already merged in PR #16/#15. The forward rule remains: merge only branches where `git merge-base --is-ancestor origin/main <branch>` succeeds. Evidence: `BLOCKERS.md`. |
| Queue | After T-051 the unblocked module backlog is again empty: T-032/T-014 need the host verification, T-018 needs T-014/real outcomes, T-016/T-017 need product scope, regional FI needs a fresh source sheet. |

## 2026-09-12 (second pass) — T-048 CLI coverage + help/--days fixes; T-049 dead-export cleanup

| Item | State |
|---|---|
| Branch / base | `arena/01a0930f-salesos-grants`, based on `main` @ `6ac147d` (merge of PR #12; tree also carries PR #13 = T-038…T-046). **`main` advanced mid-session to `39a53e1`** ("Merge branch 'docs/archive-completed-md'", authored by `repo_bot@salesos.local`) and this branch merged it with no conflicts. |
| Full check | `npm ci` (0 vulnerabilities) + `tsc` build clean. `npm test` **212 pass / 0 fail / 0 todo** under **UTC, Europe/Stockholm, Pacific/Auckland and America/New_York** (was 200: +12 CLI tests). |
| **T-048 (P3, CLI)** | Three gaps closed: (1) `strategy` and `calendar` were implemented but missing from `--help`; (2) `reminders`/`calendar` accepted `--days abc` and silently reported "no deadlines" — the same defect T-040c fixed on the API; (3) only `list`/`match` had subprocess coverage. `--help` now lists all ten subcommands, `--days` is validated (integer 1–3650, exit 1 on error) via a shared `daysFlag()`, and `test/cli.test.mjs` (12 cases) smoke-tests every subcommand incl. a live `server` boot against `/health`. Both new guards mutation-checked. |
| **T-049 (P3, dev-exp)** | Removed three dead exports — `matchGrantAll` (`server.ts`), `EMPTY` (`persist.ts`, `outcomes.ts`) — none referenced anywhere. Documented `lib/index.js` surface unchanged; the internal `EMPTY` that `persist.ts` spreads stays. |
| Registers reconciled | `technical-debt.md` §4 → resolved; `production-optimization-backlog.md` P3 dead exports + P3 coverage gaps → DONE (noting `recoverRuntime()` was already unit-tested, correcting an earlier claim); `optimization-progress.md` refreshed; `README.md` CLI examples gained `strategy` + `calendar`. |
| Decisions / blockers | Unchanged: **HD-014** is the only open decision; **BL-014/BL-003** remain external/admin. No grant facts changed. |
| ⚠ New-actor flag | `39a53e1` was committed directly to `main` by `repo_bot <repo_bot@salesos.local>` — the unregistered-actor pattern already logged as HD-010/BL-011. It is a coherent docs-archive restructure (moves finished audits/design packs to `docs/archive/completed/` with pointer stubs), so I reconciled rather than reverted; the Human should confirm whether `repo_bot` is intended automation. |
| Queue | **No implementation task is READY.** The P3 backlog (CLI coverage, dead exports) is now closed. T-032's DNS-resolved IP policy, T-014 and T-018 await HD-014; regional FI needs a fresh source sheet + a new HD. |

## 2026-09-12 — T-047 copy agreement; register reconciliation (Arena pass)

| Item | State |
|---|---|
| Branch / base | `arena/01a0930f-salesos-grants`, based on `main` @ `6ac147d` (merge of PR #12; the tree also carries PR #13 = T-038…T-046). Working tree clean at session start. |
| Full check | `npm ci` (0 vulnerabilities) + `tsc` build clean. `npm test` **200 pass / 0 fail / 0 todo** under **UTC, Europe/Stockholm, Pacific/Auckland and America/New_York** (was 195 before this session: +5 tests). |
| **T-047 (P4, copy)** | Count-noun agreement fixed: "om 1 dagar", "1 dagar kvar", "1 stängda engångsutlysningar", "1 frågor" and their English equivalents ("1 days", "1 questions", "1 closed one-off calls") are gone. `countNoun()` in `src/i18n.ts` now drives deadline notes, the briefing, next-actions, the freshness summary and the console banner (`web/app.js`), guarded by `test/plural.test.mjs` (5 cases, mutation-checked). |
| Registers reconciled | Five stale claims corrected against the code: `HUMAN-DECISIONS.md` header (HD-016 DECIDED → open decision is HD-014 only); `decisions-required.md` "not decisions" row; `technical-debt.md` §1/§3/§7 (request id + metrics exist, catalog reload resolved by T-045, suite count 200); `production-optimization-backlog.md` (P4 copy → DONE, P3 read-surface gaps → resolved by T-043, dependency diagram); `optimization-progress.md` (priority list + test count). |
| Decisions / blockers | Unchanged: **HD-014** is the only open decision (Human asked to keep it blocked); **BL-014/BL-003** remain external/admin. No grant facts changed — no `data/grants/**` edit. |
| Queue | **No implementation task is READY.** Next unblocked candidate: P3 CLI coverage for subcommands beyond `list`/`match`. T-032's DNS-resolved IP policy and T-014/T-018 await HD-014; regional FI needs a fresh source sheet + a new HD. |

## 2026-09-11 (evening, fifth pass) — T-046: request metrics

| Item | State |
|---|---|
| **T-046 (P3)** | Korrelations-id:t svarar på *vad hände med det här anropet* och `/health` på *kan tjänsten köra* — inget svarade på *är den långsam, och var*. `GET /v1/metrics` ger nu per rutt: `count`, `errorCount` (bara 5xx), `avgMs`, `maxMs`, `p50Ms`, `p95Ms`. |
| Integritet & minne | Ruttetiketter är grova (`/v1/<resurs>` eller `/v1/<resurs>/*`), så ett företags- eller ansöknings-id kan aldrig hamna i mätvärden. p95 beräknas över de senaste 200 proverna per rutt och ruttkartan är cappad till 100 etiketter med en `*`-hink för övriga — en flod av okända sökvägar kan inte växa minnet. |
| Åtkomst | Samma `x-api-key`-regel som övriga `/v1/*`. Värdena ligger i minnet och nollas vid omstart; inget skrivs till runtime-state och ingen ny beroende tillkom. |
| Verifiering | 7 nya tester (enhet + API). Manuell körning: 40 anrop mot `/v1/grants` → `avgMs 0.83`, `p95Ms 1`; 5 mot `/v1/orchestrate` → `avgMs 6.2`, `p95Ms 12`. |
| Suite | `npm test` **195 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland och America/New_York. |

## 2026-09-11 (evening, fourth pass) — T-045: the catalog reloads without a restart

| Item | State |
|---|---|
| **T-045 (P3)** | `createServer` läste `data/grants/*.json` en gång, så varje katalogrättning krävde omstart. Katalogen fingeravtrycks nu (namn + mtime + storlek, inga filläsningar) och läses om när filerna ändras — högst var `SALESOS_GRANTS_CATALOG_REFRESH_MS` ms (standard 2000, `0` låser till starttillfället). |
| Felsäkerhet | En redigering som **inte** klarar valideringen behåller förra fungerande katalog, loggar orsaken en gång och visas som `catalogState: error` i `/health` (503). En redigering kan alltså aldrig ta ner en körande instans. |
| Verifiering | 4 nya tester (3 API med temporär `SALESOS_GRANTS_DATA_DIR` + 1 enhetstest för signaturen). 5 körningar i rad gröna — throttle-kontrollen har en kort settle-fördröjning i testen, inte i produktionskoden. |
| Suite | `npm test` **187 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland och America/New_York. |

## 2026-09-11 (evening, third pass) — T-044: webhook dispatch is idempotent

| Item | State |
|---|---|
| **T-044 (P2)** | Repeated dispatches used to post the same deadlines every time. Each (`prenumeration`, `bidrag`, `stängningsdatum`) is now delivered once and recorded in runtime state (`dispatchLog`, newest 2000 entries). **Misslyckade utskick registreras inte**, så nästa körning försöker igen i stället för att tappa påminnelsen. `POST /v1/reminders/dispatch { force: true }` skickar om medvetet. |
| Förhandsvisning | `GET /v1/reminders/dispatch` visar `alreadyDelivered` per prenumeration, så man ser vad en riktig sändning skulle hoppa över. |
| Uppdelning | P2-posten i backloggen var två saker i en: idempotens (inga beroenden) och DNS-upplöst IP-blockering (kräver HD-014). Bara den senare är kvar, och den ligger kvar blockad per ditt beslut `keep_waiting`. |
| Verifiering | 11 nya tester (motor, persistens, API). Mutationstest: utan dedup-mängden faller API-testet — det är alltså en äkta vakt, inte en tautologi. |
| Suite | `npm test` **183 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland och America/New_York. |

## 2026-09-11 (evening, second pass) — T-043: tests for the read surfaces, and a health probe that can fail

| Item | State |
|---|---|
| **T-043 (P3)** | Six new tests cover the endpoints every client depends on: `/v1/orchestrate` (full shape at a fixed `now`), `/v1/briefing` in both languages, `/v1/aid` (de minimis headroom), `/v1/compare` (only the requested ids), and the dispatch **preview**, which must stay dry. |
| `/health` | Now reports `runtimeState: ok\|error` and answers **503** when the runtime state file is unreadable — a corrupt state fails a probe instead of hiding until the next write. No state contents are exposed. |
| Suite | `npm test` **172 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland and America/New_York. |
| Remaining | The last open backlog item that matters is webhook dispatch idempotency + IP policy (P2), gated by HD-014 — Human asked to keep it blocked. Catalog reload and latency percentiles are P3 and both depend on the HD-014 host contract or a real performance question. |

## 2026-09-11 (evening) — T-042: the console survives a packaged install

| Item | State |
|---|---|
| **T-042 (P2)** | The npm/git package ships no `data/companies` (HD-002), so a host install answered `GET /v1/companies` with `[]` and every company-scoped call failed — the console showed a bare error string. It now renders a create-profile form (`POST /v1/companies`) and continues straight into the normal flow; a text input can no longer smuggle `NaN`/`null` into the stored profile. |
| End-to-end proof | Ran the server against a package-layout data dir (`SALESOS_GRANTS_DATA_DIR` with only `grants/`): `/v1/companies` → `[]`, `POST /v1/companies` → 201, `/v1/orchestrate` → 22 matches and 4 next actions, non-numeric figure → 400. |
| Tests | New `test/console-empty-state.test.mjs` loads `web/app.js` against a DOM shim with fetch failing; verified that the pre-fix build does **not** satisfy the assertion. |
| Suite | `npm test` **166 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland and America/New_York. |
| Sandbox incident | The environment was re-cloned between turns (the documented A3-F1 pattern). The tree was verified to equal the pushed commit `5271267` plus the pending diff before the branch pointer was recovered with `git reset --soft`; no history rewritten, nothing lost. Branch now `5271267` + `fdfa60c`. |

## 2026-09-11 (later) — T-041 shipped; HD-016 DECIDED; two decisions closed

| Item | State |
|---|---|
| **T-041 (P2)** | Every response now carries `x-request-id` (caller id echoed when it is a simple token, otherwise a generated UUID) and the id appears in the 5xx log line, so a customer report can be matched to a log entry. `SALESOS_GRANTS_WEBHOOK_HOSTS` restricts outbound webhook targets when configured; unset keeps today's behaviour. |
| **HD-016 DECIDED (Human)** | Expired rows are **kept** with the honest "closed" wording; recurring rows are updated when the next round is published and source-dated; the freshness report stays **informational** (no CI gate); 90-day threshold; Human remains the fact gate per row. No `data/grants/**` change. |
| **D-03 partially resolved (Human)** | Webhook host **allowlist** chosen and implemented; DNS-resolved IP/metadata blocking and dispatch idempotency stay with T-032/HD-014. |
| **D-05 closed (Human)** | No CI gate for freshness — CLI/API/console only. |
| **HD-014 (Human)** | Keep it blocked; effort goes to unblocked work instead (T-041 was that work). |
| Verification | `npm ci` (0 vulnerabilities) + build clean; `npm test` **164 pass / 0 fail** under UTC, Europe/Stockholm, Pacific/Auckland and America/New_York. |

## 2026-09-11 — T-038/T-039/T-040 shipped; HD-016 raised; docs reconciled

| Item | State |
|---|---|
| Branch / base | `arena/01a08e1b-salesos-grants`, based on `main` @ `18facc2` (PR #11 merge). Working tree was clean at session start — no unrelated work was reset. |
| Full check | `npm ci` (0 vulnerabilities) + `tsc` build clean. `npm test` **161 pass / 0 fail / 0 todo** under **UTC, Europe/Stockholm, Pacific/Auckland and America/New_York** (was 141 before this session: +15 tests). |
| **T-038 (P1, product defect)** | A closed call was sold as actionable: on 2026-09-11 `vinnova-test-demo-smf-2026` (window closed 2026-09-08) ranked **3rd of 22** with "Sök – kraven är uppfyllda", and `orchestrate().next` proposed drafting it. Fixed: `isWindowClosed()` distinguishes "closed" from "opens later"; the sort key is now status → window state → phase → score; recommendation wording is closed/upcoming-aware (sv + en); next-actions skip closed windows. No grant facts changed. |
| **T-039 (P2, automation)** | `src/engine/freshness.ts` + `GET /v1/freshness` + `node lib/cli.js freshness` + a console banner. Replaces the manual point-in-time audit with a deterministic report; rows are `DEAD` (closed && !recurring), `CLOSED` or `STALE`. Report-only: no `data/**` writes. |
| **T-040 (P2/P3, integrity + observability)** | Profile-shape validation (`src/profile.ts`, 400 instead of silently degrading every rule to `unknown`); 5xx-only JSON error logging with optional per-request log; `http(s)`-only webhook URLs, `thresholdDays` 1–365 and a 5 s per-attempt timeout; `days` query validation; constant-time `x-api-key`; `formkok` default removed from the console. New tests cover companies, the application lifecycle, static serving and logging. |
| Docs reconciled | README (SV+EN: 22 rows, Nordic implemented, freshness + validation + logging), ARCHITECTURE (seven agents, 22 rows, T-024/T-036 DONE, freshness module, T-038 sort), DATA-MODEL (sort order + `FreshnessReport`), docs/README.md (new `docs/status/` registers + ownership rules), plus five new registers: `documentation-status`, `decisions-required`, `production-optimization-backlog`, `technical-debt`, `optimization-progress`. |
| New decision | **HD-016 (OPEN)** — policy for expired catalog rows and freshness gating. Two rows have closed windows today; `AGENTS.md` §3.4 forbids agents from changing grant facts, so the data half needs the Human. |
| CI caveat | Unchanged: all six `build-test` jobs still fail in 2–5 s with **zero steps** — re-verified today (`main` run `34484262931`, plus every PR run). BL-014/BL-003 remain delegated to a GitHub-admin-capable Human/agent. Local four-timezone evidence is the substitute, not an authority. |
| Other in-flight work | **PR #12** (`arena/01a08877-salesos-grants`, another Arena session) is open and untouched by this session: a 17-file development-source audit + `scripts/ci-local.sh` local matrix runner. No file overlap with this batch. |
| Queue | **No implementation task is READY.** HD-014 (host/CRM) and HD-016 (expired rows) are the open decisions; T-032 awaits HD-014; T-018 awaits T-014; T-016/T-017 await product scope; regional FI (ev. T-040-new) needs a fresh source sheet. |

## 2026-09-08 — Full verification green; HD-015 DECIDED; PR #11 merged; PR #10 closed

| Item | State |
|---|---|
| Full check | `npm ci` (0 vulnerabilities) + `tsc` build clean. `npm test` **141 pass / 0 fail / 0 todo** + exactly one smoke marker (22 grants) under **UTC, Europe/Stockholm, Pacific/Auckland and America/New_York**. |
| Catalog integrity | 22 rows, 22 unique ids, 0 rows missing `sources[]`/`checkedOn`; the six Nordic rows are exactly the two approved batches; `checkedOn 2026-09-08` on precisely the three touched rows (`eurostars`, `fi-bf-rd-smf-2026`, `no-ipn-industri-og-tjenester-2026`). |
| T-036 claim re-proof | 14/14 encoding claims re-verified against the built package: no invented `closes`/`fundingRate` on IPN, no `amount`/`fundingRate`/`applicationWindow` on BF, no employee hard gate, soft EUR 300 M ceiling, Eurostars still a single `["EU"]` row with the IFD source, no extra DK row, no regional FI row, and a SEK profile against the EUR ceiling still evaluates `unknown` (no FX). |
| Package/secrets | `npm pack --dry-run` leaks 0 private paths (`web/`, `docs/`, `test/`, `src/`, `data/companies` all absent). Secret scan: only the two documented scan *patterns* in the workflow/audit docs; no credentials. |
| HD-015 | **DECIDED (Human, 2026-09-08)** — recommended default approved in full: Q1 yes (both rows), Q2 defer regional FI, Q3 English canonical region tokens when it is done, Q4 yes (Eurostars note on the existing row), Q5 DK fail-closed. |
| PR #11 | Merged to `main`. T-036 → DONE. Catalog = 22 rows. |
| PR #10 / BL-017 | Closed **without merging** on the Human's explicit instruction. It was a stale pre-reset branch with unrelated history whose merge would have deleted ~2 078 lines from `main`. BL-017 → closed. |
| CI caveat | The six `build-test` jobs still fail in 2–3 s with **zero steps executed** — BL-014 (broken runner), not a content failure; GitGuardian passes. Merge proceeded on local four-timezone evidence with the Human's explicit acknowledgement. BL-014/BL-003 remain open and delegated. |
| Queue | **No implementation task is READY.** `HD-014` is the only open decision and gates T-032/T-014; T-018 awaits T-014; T-016/T-017 await product scope; regional FI (ev. T-038) needs a fresh source sheet + region vocabulary. |

## 2026-09-08 — Session recovery + BL-017: PR #10 identified as an unmergeable stale branch

| Item | State |
|---|---|
| Sandbox recovery | The environment reset again (the A3-F1 pattern): the working tree reappeared as uncommitted changes with the branch pointer on `de99616`. Verified against the remote **before** touching anything — `git ls-remote` showed `arena/01a0817e-salesos-grants` at `9c12f22`, and `git diff --cached 9c12f22` was **empty**, i.e. the tree was byte-identical to the pushed T-036 commit. Recovered with `git reset --soft 9c12f22`; no history was rewritten and nothing was lost. |
| Baseline re-verified | `npm ci` + build clean; `npm test` **141/141** + smoke (22 grants) under UTC, Europe/Stockholm and Pacific/Auckland. |
| New finding | A previously unseen **PR #10** (`arena/01a07be7-salesos-grants`, "T-029 Nordic model prerequisites") is open against `main`. It is a **stale pre-reset branch**: no common ancestor with `main` (92 commits vs 1 after the squash), GitHub reports `CONFLICTING`. |
| Why it must not merge | Every stated T-029 criterion is **already on `main`** via merged PR #8 — `CURRENCIES` includes DKK/NOK, fail-closed monetary comparison has 6 passing tests, `src/timezones.ts` provides IANA window zones, and the catalog count assertion is relative. PR #10 carries **no unique grant facts** (its country files are absent; its `2026.json` id set matches `main` exactly). Merging it would **delete 14 files / ~2 078 lines** present on `main`: `src/timezones.ts`, six test files (`persist`, `nordic-catalog`, `currency`, `catalog-validation`, `ics`, `strategy`), all four Nordic rows, Audit #2, Audit #3 and the T-035 source sheet. It also revives a **competing profile design** (flat `reportingCurrency`/`revenueLocal`/`*Local`) that `main` deliberately superseded with the nested `localFinancials` block. |
| Action taken | Logged as **BL-017 (OPEN)** in `BLOCKERS.md` with the full evidence. **No PR was closed** — closing another agent's PR is a Human/admin call, so this is recommended, not executed. Recommended resolution: close PR #10 without merging. |
| Queue | Unchanged and correct: **T-036 remains the only REVIEW item**, gated on HD-015 (PR #11). HD-014 gates T-032/T-014; T-018 awaits T-014; T-016/T-017 await product scope; BL-003/BL-014 remain delegated. No implementation task is READY. |

## 2026-09-08 — T-036 second Nordic batch encoded (HD-015 recommended default, PENDING Human ✔)

| Item | State |
|---|---|
| Context | PR #9 merged to `main` (`de99616`): T-024 + T-035 + T-037 are in. A catalog-vs-audit reconciliation confirmed that every **approved** candidate (HD-012 batch 1, HD-013 rows 1–2) is imported and that the only identified-but-unimported items are exactly the ones HD-015 gates. |
| T-036 scope | Encoded the HD-015 **recommended default** so the rows are ready for review the moment the Human answers: `no-ipn-industri-og-tjenester-2026` (Q1), `fi-bf-rd-smf-2026` (Q1) and the Eurostars IFD Danish-cap note on the existing row (Q4). Q2/Q3 (regional FI) deferred and Q5 (DK fail-closed) honoured — no DK row, no regional FI row. |
| ⚠ Decision status | **HD-015 is still OPEN.** These rows are encoded on the session branch as a prepared deliverable, not as an acted-on default. They must not be merged before the Human answers HD-015 Q1/Q4 and performs the per-row facts review (same protocol as T-024). |
| Source re-verification | All three primary pages re-fetched **2026-09-08** before encoding: Forskningsrådet IPN (Status Aktiv, Søknadsfrist Løpende, Kr 1 000 000–16 000 000, 12–48 måneder, start 15 apr 2026–15 apr 2027, ramme Kr 678 000 000, partner-eller-FoU-leverandør, Foretaksregisteret, insentiveffekt); Business Finland R&D for SMEs/midcaps (Continuous call, SME < 250 & ≤ 50 M€/43 M€ or midcap ≤ 300 M€ group turnover, grant 50/60 % SME and 40/50 % midcap, loan ≤ 50 % (70 % justified), page updated 20.11.2024); IFD Eurostars 3 Call 11 (max EUR 300,000 per Danish partner, min EUR 50,000, EUR 500,000 for all Danish partners, no Danish SME → no IFD funding). `checkedOn` = 2026-09-08 on all three touched rows. |
| Fail-closed discipline | No `fundingRate` invented on either row (both are state-aid/size matrices, not single numbers). No `amount` on the BF row — the service page publishes no frame. No `closes` on IPN and no `applicationWindow` at all on BF — both are continuous/rolling. The IPN partner requirement is an OR (partner **or** R&D provider) and is therefore a **soft** `exists` rule with the full text in the label; unmodellable facts (Foretaksregisteret registration, incentive effect, grant-vs-loan, competitive discretion) live in `watchFor` in sv/en. |
| Tests | +9 in `test/nordic-catalog.test.mjs` (structural facts, no-invented-rate/amount/window, soft OR rule, soft EUR midcap ceiling with **no** employee hard gate, SEK-vs-EUR fail-closed → `unknown`, FI midcap eligible + rolling, NO company sees IPN, Eurostars note + no new DK row, no regional FI row). Two existing expectations updated for the larger catalog: the HD-012-only shortlist assertion became a HD-012+HD-015 assertion, and the SE `consortiumCo` histogram went 5 → 7 ineligible (the two new NO/FI rows are correctly geography-ineligible). |
| Verification | `npm run build` clean; `npm test` **141 pass / 0 fail / 0 todo** + smoke (22 grants) under UTC, Europe/Stockholm and Pacific/Auckland. |
| Catalog size | 16 SE/EU + 6 Nordic = **22** rows. |
| Queue | T-036 → REVIEW (blocked on HD-015 + facts review). HD-014 still gates T-032/T-014; T-018 awaits T-014; T-016/T-017 await product scope; BL-014/BL-003 remain with the Human/admin. |

## 2026-09-08 — T-037 cross-process lock steal/release race fix

| Item | State |
|---|---|
| Context | Routine `fortsätt` state check after a sandbox re-clone re-ran the suite; the T-031 test `overlapping cross-process upserts retain every distinct record` failed once under `TZ=Pacific/Auckland` (19 !== 20). Reproduced (~1/63 full-suite runs) and root-caused before any fix was written; sandbox restored byte-identical from pushed `c6c425a` first (same recovery as A3-F1). |
| Root cause | `withRuntimeLock` proved the *recorded* lock owner dead (`kill(pid, 0)` → ESRCH) and then unlinked whatever file sat at the lock path. If that owner's lock had been released and **reacquired by a live process** between proof and unlink (easy to hit on 2 cores × 20 children), the new owner's lock was deleted → two holders → lost update. Second cascade: a robbed holder's release deleted the *next* owner's lock. |
| Fix | `src/persist.ts` lock protocol, zero-dependency and API-unchanged: (1) steal re-verification binds the dead-owner proof to the exact file instance (dev/ino/mtime/size/pid) and re-reads immediately before the unlink — a released-and-reacquired lock is a different instance and is never stolen; (2) owner-checked release removes the lock only while it still names this process (no cascade); (3) post-acquire verification (fstat vs stat) turns a stolen fresh lock into a safe retry, not a double hold; (4) deadline checked at the top of the acquisition loop. Live owners are never stolen from, at any age. Residual exposure (preemption between the final identity check and the unlink) is documented in the code — no portable POSIX file operation can close it. |
| Tests | +2 in `test/persist.test.mjs`: a dead owner's lock is stolen so waiters are not blocked; a live owner's lock is never stolen (waiter blocks, then proceeds after release). Existing 20-worker overlap test unchanged. |
| Verification | Build clean; full suite **132/132** under UTC, Europe/Stockholm and Pacific/Auckland; stress far beyond suite cadence: **200×** persist file + **40×** full suite (both `TZ=Pacific/Auckland`, the reproducing zone) + **3×** under full CPU load — **0 failures** (unpatched code failed ~1/63); secret scan and `git diff --check` clean. |
| Scope | No `data/grants/` changes, no grant facts, no API surface change. One deliberate edge-behavior change: non-ENOENT errors while stat-ing the lock now surface immediately instead of degrading into the 5 s busy-timeout (fail loudly). |
| Queue | T-037 joins T-024/T-035 in REVIEW on PR #9. PR #9 facts review + HD-015 + HD-014 still rest with the Human; batch-2 encoding (ev. T-036) still gated by HD-015. |

## 2026-09-07 — Arena Audit #3: post-PR #8 merge verification (read-only, all PASS)

| Item | State |
|---|---|
| Scope | Independent re-verification of the five PR #8 tasks on merged `main` (`2dc7f37`), in a temporary git worktree; no tracked files modified; worktree removed afterwards. Report: `docs/ai-development/audits/2026-09-07-arena-audit-03.md`. |
| Probes | **13/13 PASS**: T-030 exact ICS `DTSTART` dates + legacy fallback; T-029 currency vocabulary, fail-closed DKK/EUR rules (no FX), IANA window instants with DST and end-of-day boundaries; T-033 full-row validation + six negative shapes; T-031 corruption → `RuntimeStateError`, `.bak` recovery, refusal on valid primary; T-034 deep-equal repeated orchestration at fixed `now`. |
| Baseline | `main`: `npm ci` + build clean; `npm test` **119/119** under UTC, Europe/Stockholm and Pacific/Auckland with **exactly one** smoke marker each. |
| Hygiene | Tarball = `lib/` + `data/grants/` + README + LICENSE only; no `web/`/`docs/`/`test/`/`src/`/`data/companies`; secret scan clean. |
| Findings | No new product findings. Process notes: A3-F1 sandbox working-tree restore after re-clone (recovered byte-identical from pushed `d463db1`; soft reset, no history change); A3-F2 `gh pr edit` GraphQL bug — REST fallback used; A3-F3 BL-014 persists (403 + zero-step job failures, external). |
| Session branch | PR #9 re-verified post-recovery: tree == `d463db1`, **130/130** under UTC. |
| Queue | Unchanged: PR #9 facts review + HD-015 (+ HD-014) rest with the Human; batch-2 encoding (ev. T-036) only after HD-015. |

## 2026-09-07 — T-035 second-batch source sheet + HD-015 opened (docs-only)

| Item | State |
|---|---|
| Context | PR #8 merged and T-024 encoded earlier today; PR #9 (facts review) still open with no Human comments. BL-014 re-probed: Actions permissions and branch protection still 403 — T-025 stays delegated/external. |
| T-035 | Docs-only continuation of the D11 line: `docs/design/d11-sources-second-batch.md`. All primary pages fetched 2026-09-07. Proposed batch-2 shortlist: **NO IPN Industri og tjenestenæringer** (aktiv/löpande, NOK 1–16 M, 12–48 months, project start 15 Apr 2026–15 Apr 2027, NOK 678 M frame) and **Business Finland R&D funding for SMEs/midcaps** (continuous, SME ≤ 50 M€/43 M€ or midcap ≤ 300 M€, grants 40–60 % by size/content). |
| Deferred/watch | FI regional `yrityksen kehittämisavustus` deferred — three parallel 2026 tracks (EAKR hakujaksot incl. 2.9–30.11, Vakka-Suomi erillishaku 2.4–30.9, ReArm 15.4–31.10) + per-maakunta lines; needs region tokens (HD-015 Q3). DK fail-closed after Virksomhedsguiden re-scout (advisory check closes 8 Sep; defence/cluster items niche). BF DTA/NIY: watch only — primary says calls "later"/likely closed; secondary blog claims not usable as sources. |
| Decision | **HD-015 opened** (OPEN): batch-2 shortlist, regional FI deferral + region tokens, Eurostars DK-cap note on the existing row, DK fail-closed confirmation. No default acted on; no `data/` changes. |
| Verification | Docs-only diff; full `npm test` **130/130** under UTC, Europe/Stockholm and Pacific/Auckland after the change; secret scan and `git diff --check` clean. |
| Queue | T-024 + T-035 in REVIEW on PR #9. Batch-2 encoding (ev. T-036) gated by HD-015 + facts review; T-032/T-014 await HD-014; T-018 awaits T-014; T-016/T-017 await product scope. |

## 2026-09-07 — PR #8 merged; T-024 first Nordic batch encoded; PR #9 open

| Item | State |
|---|---|
| Merge reconciliation | PR #8 is **MERGED** to `main` (`2dc7f37`): T-030, T-029, T-031, T-033, T-034 are DONE. Baseline re-verified on the fresh session branch `arena/01a07d4b-salesos-grants`: 119/119 + smoke in UTC, Europe/Stockholm, Pacific/Auckland. BL-015 closed (T-029 prerequisite merged). |
| T-024 encoding | HD-012 first shortlist added as country files: `dk-2026.json` (Innobooster 200k–5M DKK, 35 %, period 4 window 2026-08-20→2026-10-15 Europe/Copenhagen), `no-2026.json` (Innovasjonskontrakter min 1M NOK rolling; SkatteFUNN 19 %, 1–48 months, rolling with 1 Sep guarantee note, Europe/Oslo), `fi-2026.json` (Sprint 75k–100k EUR, 75 %, continuous from 2026-09-01, Europe/Helsinki). `2026.json` and all 16 established rows untouched. |
| Fact stewardship | All four primary pages re-fetched 2026-09-07; the two binding Innobooster guideline PDFs read (closing the WP1 gap); new confirmed facts encoded (SkatteFUNN latest project start 31 Dec 2026, IN 45 % small-company share + ≥20 % pilot contribution, BF team/equity prerequisites, DK 750 DKK hour rate + 32/36/32 theme split). |
| Model usage | Structural DKK/NOK/EUR amounts, EUR-tagged soft SMV financial rules (fail-closed on missing/mismatched currency block; OR-semantics never yields false ineligible), hard headcount rules where categorical, per-window IANA zones. No FX, no note-only workarounds. |
| Verification | New `test/nordic-catalog.test.mjs` 11/11; `test/match.test.mjs` P-5 histogram updated (ineligible 1 → 5) with justification; full `npm test` **130/130** under UTC, Europe/Stockholm and Pacific/Auckland; `npm ci` + build clean; `node lib/cli.js list` OK; secret scan clean. |
| Commit/PR | Product + governance on `arena/01a07d4b-salesos-grants`; PR #9 open for **Human facts review** (per-row fact table in the PR description). T-024 → REVIEW. |
| External CI | BL-014 zero-step Actions failures remain external/admin-level; local gates all green. |
| Queue | After T-024: no implementation task READY. Nordic second batch needs new sourcing + Human facts review; T-032/T-014 await HD-014; T-018 needs T-014; T-016/T-017 need product scope. |

## 2026-09-07 — T-034 deterministic strategy/reporting complete; PR #8 open

| Item | State |
|---|---|
| Determinism | Optional `now` is additive on report/strategy builders and is propagated by orchestration. `generatedAt`, matching/deadlines/stats and strategy Markdown now share the caller's instant; legacy omitted-argument behavior remains. |
| Test simplification | `node --test test/*.test.mjs` already executes legacy smoke. Removed only the duplicate direct invocation; measured smoke completion markers changed **2 → 1** with coverage retained. Current workflow docs use the full npm suite. |
| Contracts | New direct report/build/orchestration tests plus `/v1/strategy` and `/v1/report`; installed package exposes both runtime and optional-Date declaration contract. |
| Verification | Focused strategy/API **19/19**. Final `npm test` **119/119** under UTC, Europe/Stockholm and Pacific/Auckland, exactly one smoke execution each. Build, tarball, declaration, CLI, audit (0), cycle, docs-link, secret and no-data-diff gates PASS. |
| Commit/PR | Product `bb0bd7b`; PR [#8](https://gitlab.com/mattex-labs/salesos-grants/pull/8) open from fixed session branch. T-034 → REVIEW. |
| External CI | Run `34147304576` reproduces BL-014: all six jobs fail in 1–2 seconds with **zero steps** at `bb0bd7b`; no project command ran. |
| Queue | No implementation task is READY. T-032/T-014 await HD-014; T-024 awaits T-029 review under BL-015; T-018 needs T-014/real outcomes. |

## 2026-09-07 — T-033 complete catalog validation implemented; T-034 claimed

| Item | State |
|---|---|
| Validator | A2-R6 closed: optional object shapes, finite/ordered amount and duration, semantic/ordered dates, localized notes, recurring, IANA zone, HTTP(S) URL/source and geo-set authority are validated. Rule ranges/types are tightened. |
| Authority | Named sets reuse `src/engine/geo.ts`; ISO country tokens are alpha-2. No parallel set registry added. |
| Data | All 16 rows validate byte-unchanged; no grant/company data diff. |
| Verification | New table matrix 31/31; focused catalog/currency/deadline 64/64; final full `npm test` **114/114** under UTC, Europe/Stockholm and Pacific/Auckland; installed package, npm audit, import-cycle and docs gates PASS. |
| Commit | `da66cbe` pushed to fixed session branch. |
| Task state | T-033 → REVIEW. T-034 deterministic report/test cleanup → IN_PROGRESS as highest unblocked safe task; T-032 remains blocked by HD-014. |

## 2026-09-07 — T-031 runtime durability implemented; T-033 claimed

| Item | State |
|---|---|
| Corruption | Runtime v1 is structurally validated. Malformed/partial/unsupported state throws and reaches API as 500; it is never replaced by an empty pipeline. Legacy unversioned state upgrades lazily. |
| Write safety | Whole read-modify-write transaction is locked; unique mode-0600 temp files are fsynced then atomically renamed; validated previous state is retained in `.bak`; recovery is explicit and refuses a valid primary. |
| Overlap safety | 20 simultaneous child-process upserts retain all records; overlapping delayed/fast API PATCH requests preserve both field changes; POST company×grant is transactional. |
| Compatibility | Runtime path/env and sync public CRUD behavior remain; read does not create a directory; no runtime dependency or automatic/destructive migration added. |
| Verification | Focused persistence 9/9 over three stress runs; final full suite **83/83** under UTC, Europe/Stockholm and Pacific/Auckland; installed package, npm audit, secret, package-boundary and Markdown-link gates PASS. |
| Commit | `9059150` pushed to fixed session branch. |
| Task state | T-031 → REVIEW. T-033 optional catalog validation → IN_PROGRESS after priority re-evaluation; T-032 stays blocked by HD-014. |

## 2026-09-07 — T-029 Nordic model prerequisites implemented; T-031 claimed

| Item | State |
|---|---|
| Currency model | Shared `SEK|EUR|DKK|NOK`; additive `localFinancials`; currency-tagged monetary rules fail closed on missing/mismatched profile currency; no FX conversion. |
| Window model | Optional validated `applicationWindow.timeZone`; omitted value retains Europe/Stockholm including the exact legacy 23:59:59 cutoff. |
| Extensibility cleanup | Catalog tests assert uniqueness, established rows and floor rather than exact total count. No catalog/company data changed. |
| Verification | Build; focused currency 6/6; deadline 9/9 in UTC, Stockholm, Auckland, GMT−12 and GMT+14; final full `npm test` **74/74** in UTC, Europe/Stockholm and Pacific/Auckland; installed package + audit + package-boundary checks PASS. |
| Commits | `f8bc2a4` + `4d646f4`, both pushed to fixed session branch. |
| Task state | T-029 → REVIEW. T-031 runtime durability → IN_PROGRESS after queue re-evaluation. |
| Next | Version and validate runtime state, make writes atomic/recoverable, then serialize in-process mutations and test corruption/overlap. |

## 2026-09-07 — T-030 exact ICS deadline dates implemented; T-029 claimed

| Item | State |
|---|---|
| User-visible fix | `DeadlineReminder.closesOn` now carries the exact catalog close date; `toIcs()` uses it rather than reconstructing a date from rounded `daysToClose`. Legacy hand-built reminders keep the old fallback. |
| Regression proof | At fixed `now=2026-09-04T12:00Z`: Test/demo → `20260908`, Eurostars → `20260910`, Interreg → `20260911`; all were one day late before the fix. |
| Verification | Build + focused ICS/API tests (17/17) + full `npm test` under UTC, Europe/Stockholm and Pacific/Auckland: **66 pass / 0 fail / 0 todo** + explicit smoke in each zone. |
| Commit | `83e5915` — `fix: preserve exact deadline dates in ICS`; pushed to the fixed session branch. |
| Task state | T-030 → REVIEW. T-029 → IN_PROGRESS under the Human's explicit audit-and-continuation request; no Nordic grant rows may be added in T-029. |
| Next | Implement one additive currency/profile/timezone model, fail closed on incompatible monetary data, remove brittle exact catalog-count lock, then run the full matrix. |

## 2026-09-07 — Arena Audit #2: post-PR #4 truth + T-030 P0 claimed

| Item | State |
|---|---|
| Git truth | PR #4 is **MERGED**; `main` / `origin/main` = `a84cd6e`. Current fixed branch is `arena/01a07be0-salesos-grants`, created exactly from that SHA. Audit-start tree was clean; one worktree; no open PRs/issues. |
| Product truth | v0.3.0, 16 grants, deterministic rule engine, library + CLI + internal HTTP sidecar + repository-hosted SPA + local JSON pipeline. “Agents” are seven deterministic roles, not an LLM/AI runtime. |
| Local baseline | Node 22.22.3: `npm ci`, build, `npm test` under UTC / Europe-Stockholm / Pacific-Auckland all ✅ **62 pass / 0 fail / 0 todo** + explicit legacy smoke. CLI list/match, tarball install, `npm audit` and secret-pattern gate pass. |
| CI | Latest `main` run `34081862007` still has six zero-step failures; Actions/protection APIs remain 403. BL-014/BL-003 are external/admin blockers, not local-content failures. |
| Reconciled tasks | PR #4 makes T-021/T-022/T-026/T-027/T-028 DONE. T-023 was already DONE via PR #7. T-024 stays BL-015-blocked; HD-014 remains open. |
| New P0 | A2-R1: ICS dates are one day late (`closes=2026-09-08` emitted `DTSTART=20260909`) because calendar code reconstructs a date from rounded `daysToClose`. T-030 is IN_PROGRESS before T-029. |
| Other top risk | Runtime corruption/lost-update behavior, outbound webhook SSRF/timeout/idempotency, missing tenant authz, active uncalibrated global score learning, incomplete optional schema validation and SEK/EUR currency drift. |
| Documentation | Added Audit #2 and a canonical `docs/README.md` map; stale merge state and current-vs-historical boundaries are being reconciled in this checkpoint. |
| Next | Finish T-030 exact ICS dates, verify/commit/push; then implement T-029 Nordic model prerequisites. Full evidence: `docs/ai-development/audits/2026-09-07-arena-audit-02.md`. |

## 2026-09-07 — PR #4 refreshed after PR #7 (`main` = `18b16f0`)

| Item | State |
|---|---|
| Trigger | Human requested PR #4 merge; pre-merge verification found `origin/main` had advanced to `18b16f0` by PR #7. The branch was unshallowed and `origin/main` was merged before attempting PR #4 merge. |
| Integrated from PR #7 | `docs/design/d11-sources-no.md`, `docs/design/d11-sources-fi.md`, `docs/design/d11-hd012-decision-pack.md`, `docs/design/t021-nordic-model-prereqs.v1.md`; no `data/grants/**` rows from PR #7. |
| Governance resolution | Kept the v2 task register from PR #4, marked PR #7's source-sheet/HD-012 work as T-023 DONE, recorded HD-012 as DECIDED, and remapped PR #7's old Nordic-prereq `T-021` into v2 as T-029 READY to avoid colliding with PR #4's T-021 September expansion. |
| Queue after refresh | PR #4 work remains in REVIEW until merge; next autonomous task after that is T-029 (Nordic full-model prerequisites). T-024 Nordic encoding stays blocked by BL-015 until T-029 lands. |
| Verification | Required reset/install/test leg before merge work and post-conflict-resolution `npm test` both ✅ **62 pass / 0 fail / 0 todo** + legacy smoke (16 grants). `git diff --check` passed. |
| CI caveat | BL-014 GitHub Actions zero-step `build-test` failures remain external/admin-level; GitGuardian has been green on PR #4 heads. |

## 2026-09-07 — Arena session `01a078e3`: HD-012 formalized, T-021 queued as the next prerequisite

| Item | Value |
|---|---|
| Decision captured | The structured ask-user answers for **HD-012** are now formalized in `HUMAN-DECISIONS.md`: keep `data/grants/2026.json`, add `dk|no|fi-2026.json` later, do **not** use note-only/local-FX shortcuts, do **not** duplicate EU programmes, and use the first shortlist already evidenced in WP1–WP3. |
| Consequence | Nordic encoding is **still blocked**, but no longer by an open Human decision. It is now blocked by a concrete engineering prerequisite: **T-021** (`docs/design/t021-nordic-model-prereqs.v1.md`). |
| T-021 | New task defined: additive multi-currency model support + fail-closed monetary rule semantics + optional per-grant timezone + test cleanup away from exact global grant-count locking. |
| No code/data movement | This step changed governance/design files only. `data/grants/`, runtime code, and schema implementation remain untouched. |
| Verification | No test rerun in this micro-step because the branch change is docs/governance only; the latest code-state verification on this branch remains `npm ci --silent`, `npm run build --silent`, `TZ=UTC npm test --silent`, `TZ=Pacific/Auckland npm test --silent` = green earlier the same day. |
| PR impact | PR #7 should now describe **WP2/WP3 + HD-012 decided + T-021 queued**, rather than an unresolved decision gate. |
| Next | Next in-order execution candidate is **T-021**. Only after T-021 lands should T-020 resume with the first encoded Nordic rows. |

## 2026-09-07 — Arena session `01a078e3`: T-020 WP2 Norge + WP3 Finland, branch refreshed to current `main`

| Item | Value |
|---|---|
| Branch / base | `arena/01a078e3-salesos-grants`, refreshed by merging `origin/main` = **`9e0e4f9`** (PR #6 merged after the previous governance-only push). |
| Queue decision | Per Human instruction (**ignore GitHub Actions/billing as a stop signal**), next in-order work continued under **T-020** rather than pausing on BL-014. |
| Scope | **WP2 + WP3** delivered: `docs/design/d11-sources-no.md` and `docs/design/d11-sources-fi.md`. **No** `data/grants/` edits, no schema edits, no invented catalog facts. |
| Norway findings | Strong first NO candidates documented from primärkällor: **Innovasjon Norge innovasjonskontrakter** (rolling, min 1 MNOK, pilotkundssamarbete) and **SkatteFUNN** (`type: tax`, 19 %, guarantee date 2026-09-01, rolling call). **Forskningsrådet IPN industri og tjenestenæringer 2026** documented as a plausible third NO row, but not default in the first batch because partner/FoU-supplier logic is harder to encode safely. |
| Finland findings | **Business Finland Sprint** documented from the active call opened 2026-09-01 and positioned as the first FI flagship. **Tempo** is explicitly closed and must not be resurrected from old guides. `yrityksen kehittämisavustus` is documented as a **regional** FI path, not a falsely national one. |
| Guardrails kept | Altinn marked as **index only**; NORSIS remains **closed as a source**; HD-012 / BL-015 still block only WP5/WP6 (schema + encoding), not the source-sheet investigation track. |
| Verification | Post-merge local verification rerun this session after conflict resolution: `npm ci --silent`, `npm run build --silent`, `TZ=UTC npm test --silent`, `TZ=Pacific/Auckland npm test --silent` — green. |
| PR handling | The already-open branch PR can now be treated as **refreshed/superseded** rather than stale: it includes the `main` merge and the next queue artifacts (WP2 + WP3). |
| Next | **WP4 / HD-012** decision point. A compact decision pack now exists in `docs/design/d11-hd012-decision-pack.md`; after Human answers, the next step is WP5 schema-only or WP6 first encoded rows depending on that outcome. |

## 2026-09-07 — T-028 catalog freshness report prepared

| Item | State |
|---|---|
| Task | T-028 picked after T-027 moved to REVIEW; report-only catalog audit. |
| Deliverable | Added `docs/design/catalog-freshness-2026-09.md` using `loadGrants()` evidence: 16/16 rows have `sources` + `checkedOn`, all checked within 3 days, 3 rows close within 7 days, 10 rows are rolling/no-window, and no row is stale >30/60/90 days. |
| Governance | T-028 moved to REVIEW. No additional READY task is defined in the v2 register; blocked work remains gated by HD-012/HD-014/BL-015/BL-014. |
| Verification | Required reset/install/test leg before work and post-report `npm test` both ✅ **62 pass / 0 fail / 0 todo** + legacy smoke (16 grants). |
| Data policy | No `data/grants/**` changes; any future source/date correction still needs source evidence and Human approval. |

## 2026-09-07 — T-027 September watchlist prepared

| Item | State |
|---|---|
| Task | T-027 picked after T-026 moved to REVIEW; docs-only research/watchlist scope. |
| Deliverable | Added `docs/design/september-watchlist-2026-09.md` covering LIFE `LIFE-2026-CET-INDUSTRY`, I3 `I3-2026-INV1/INV2a`, Klimatklivet 2026/2027 and Innovation Fund IF25/IF26. |
| Classification | IF25 is `do-not-add` because it is closed; LIFE/I3 remain `watch` / `candidate-needs-HD`; Klimatklivet and IF26 remain `watch`. No active grant rows were added. |
| Governance | T-027 moved to REVIEW. Future catalog promotion requires a new `HD-` entry before any `data/grants/**` change. Next READY task is T-028. |
| Verification | Required reset/install/test leg before work and post-doc `npm test` both ✅ **62 pass / 0 fail / 0 todo** + legacy smoke (16 grants). |

## 2026-09-07 — T-026 SalesOS host/CRM contract pack prepared

| Item | State |
|---|---|
| Task | T-026 picked from the v2 queue after `fortsätt`; docs-only scope, no product code and no grant-data changes. |
| Deliverable | Added `docs/design/salesos-host-contract.v1.md`: current standalone/runtime capabilities, canonical data boundary, integration options A/B/C, rejected patterns, recommended default and exact HD-014 choices. |
| Governance | T-026 moved to REVIEW; HD-014 now points to the decision pack; T-014 remains blocked until HD-014 is answered. Next READY tasks are T-027 then T-028. |
| Verification | Required reset/install/test leg before work and post-doc `npm test` after the deliverable both ✅ **62 pass / 0 fail / 0 todo** + legacy smoke (16 grants). |
| CI caveat | BL-014 still applies to GitHub Actions and is delegated/admin-level; local docs work continues. |

## 2026-09-07 — Task register v2 created

| Item | State |
|---|---|
| Request | Human asked: “Analysera och skapa nytt task register”. |
| Baseline | Required reset/install/test leg ran on `arena/01a0744e-salesos-grants`: `npm test` ✅ **62 pass / 0 fail / 0 todo** + legacy smoke (16 grants). Re-ran `npm test` after the docs/register rewrite with the same green result. |
| Register change | Old verbose `TASKS.md` archived to `docs/ai-development/archives/TASKS-legacy-2026-09-07.md`; new authoritative `TASKS.md` is a compact v2 board with selection order, open PR mapping and next READY docs-only tasks. |
| New IDs | T-022 = this register reset; T-023 = PR #7 Nordic WP2/WP3 + HD-012 decision pack; T-024 = future Nordic encoding after HD-012; T-025 = GitHub Actions/admin repair; T-026 = READY SalesOS host/CRM contract pack; T-027/T-028 = READY docs-only research/maintenance tasks. |
| Decisions/blockers | HD-014 opened for SalesOS host/CRM contract. BL-015 retargeted to T-024/future Nordic encoding. BL-003/BL-014 remain open and delegated to GitHub-admin-capable tooling. |

## 2026-09-07 — PR #4 refreshed after PR #6 (`main` = `9e0e4f9`)

| Item | State |
|---|---|
| New `main` tip | `origin/main` advanced to `9e0e4f9` by PR #6 (`T-009 + T-010: remove publish script, harden API`). This fixed session branch merged `origin/main` after an unshallow fetch. |
| Adopted from PR #6 | T-009 script deletion; T-010 API hardening (`400/401/413`, optional API key, CORS env, 1 MiB body limit, `--host`, default `127.0.0.1`); local T-015 dispatch retry; HD-002/006/007/008 decisions; HD-005 Q6 outcome/no Göteborg exclusion encoded. |
| T-019 state | Region string-`eq` support is now on `main` via PR #6. PR #4 previously had the same implementation; after the refresh T-019 is recorded DONE and PR #4's active payload is T-021 catalog expansion plus reconciliation. |
| T-021 state | Preserved the two approved entries: `vinnova-test-demo-smf-2026` and `energimyndigheten-cetpartnership-2026`; catalog count remains 16. No LIFE/I3/Klimatklivet/IF25/IF26 active entries. |
| BL-014 handling | User clarified that Actions/admin checks should be left to a different GitHub-admin-capable AI/model. BL-014 remains open for merge confidence/required checks but is not treated as a local-code stop signal. |
| External work | PR #7 is open separately for T-020 WP2/WP3 Norway/Finland source sheets; this branch does not duplicate it unless asked. |
| Verification | After conflict resolution: `npm run build && npm test` ✅ **62 pass / 0 fail / 0 todo** + legacy smoke (16 grants); TZ matrix ✅ UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney, each 62/0/0. Pushed merge commit `4464dbd` plus governance status; PR #4 is OPEN/MERGEABLE. Actions still reproduce BL-014 on refreshed heads (zero-step `build-test` failures); GitGuardian passes. See PR #4 checks for newest run IDs. |

## 2026-09-07 — PR #4 reconciled with `main` after PR #5

| Item | State |
|---|---|
| New `main` tip | `origin/main` advanced to `5880653` by PR #5 (`T-020: D11 nordic catalog investigation plan (DK/NO/FI)`). This branch merged `origin/main` instead of rebasing/switching, per the fixed-session-branch rule. |
| Conflict policy | Kept the newer post-PR3/T-019/T-021 implementation state from PR #4, added PR #5's docs-only D11 deliverables, and preserved main's task IDs by renumbering the September catalog expansion from T-020→**T-021**, HD-012→**HD-013**, BL-015→**BL-016**. |
| Integrated PR #5 artifacts | `docs/design/d11-nordic-catalog-investigation.v1.md`, `docs/design/d11-sources-dk.md`; `TASKS.md` now records T-020 as DONE and `HUMAN-DECISIONS.md`/`BLOCKERS.md` keep HD-012/BL-015 open for future Nordic encoding. |
| Active PR #4 payload | After PR #6, T-019 is on `main`; PR #4 now mainly adds T-021 (two HD-013-approved catalog entries) and keeps catalog count 16. No LIFE/I3/Klimatklivet/IF active entry was added. |
| Historical caveat | This section predates PR #6; PR #6 has since merged into `main` and was integrated in the newer 2026-09-07 section above. |
| Verification | After merge-resolution: `npm run build && npm test` ✅ **62/62 pass / 0 fail / 0 todo** + legacy smoke; TZ matrix ✅ UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney. BL-014 still means GitHub Actions is expected to fail at zero steps despite local green tests. |

## 2026-09-07 — T-021 implemented: catalog now 16 entries

| Item | State |
|---|---|
| Branch / HEAD | Fixed branch `arena/01a0744e-salesos-grants`; T-021 implementation commit `e15897a` on top of governance scope commit `6086c9f`. |
| Scope | HD-013 Human answer selected `default_1_2`: add only Vinnova Test/demo SMF 2026 and Energimyndigheten CETPartnership 2026. LIFE/I3/Klimatklivet/Innovation Fund IF26 were **not** added as active grants; they remain watch/research backlog. |
| Data result | `data/grants/2026.json` now has **16** entries. New IDs: `vinnova-test-demo-smf-2026` (Vinnova, max 1 Mkr / 70 %, closes 2026-09-08 kl 14:00) and `energimyndigheten-cetpartnership-2026` (CETPartnership via Energimyndigheten, step-1 deadline 2026-10-08 kl 14:00, partners in at least two other countries). Both carry official sources and `checkedOn: 2026-09-07`. |
| Tests/docs | Exact count/status expectations updated in `test/catalog.test.mjs`, `test/match.test.mjs`, `test/smoke.test.mjs`; README + DATA-MODEL count/source-date text updated. No engine/API surface changed. |
| Verification | `npm run build && npm test` ✅ **62/62 pass / 0 fail / 0 todo** + legacy smoke, now reporting 16 grants. TZ matrix ✅ UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney. CLI `show` probes for both new IDs load and compute urgency. |
| CI caveat | BL-014 still applies: GitHub Actions fails at zero steps on branch/PR runs, unrelated to local content. PR #4 remains the integration PR and still needs Human review/merge after Actions/settings are fixed. |
| Next queue | T-021 is in REVIEW. T-009/T-010/T-015/T-019 are now integrated via PR #6. T-020 future Nordic encoding remains HD-012/BL-015-blocked; T-014 needs a SalesOS data/CRM contract; T-016/T-017 need explicit prioritisation. |

## 2026-09-07 — Arena session `01a0744e`: no code task unlocked; T-021 prepared

| Item | State |
|---|---|
| Branch / base | Fixed branch `arena/01a0744e-salesos-grants`; reset to remote head `9e9d383e2011` at start of work leg. `origin/main` remains `0278e33303c8` after fetch. |
| Mandatory verification | First command for the leg completed: `git fetch origin arena/01a0744e-salesos-grants && git reset --hard FETCH_HEAD && npm ci --silent && npm test` → **node-test 50/50 pass / 0 fail / 0 todo** + legacy smoke green. |
| PR #4 / BL-014 | PR #4 remains OPEN/MERGEABLE, but all six GitHub Actions matrix jobs still fail at zero steps; GitGuardian passes. Observed failures include `34005224356`/`34005226659` at `9e9d383` and `34066153128`/`34066155173` at `a5199c5`. This is still BL-014 / Human-side Actions settings or quota, not local content. |
| Queue result | No existing code task became claimable: T-019 is in REVIEW; T-009 waits HD-006; T-010 waits HD-007; T-014/T-015/T-018 need product/security/host decisions; T-016/T-017 need explicit prioritisation. |
| New planning work | September 2026 catalog reconnaissance from official sources was turned into **T-021** (catalog expansion) plus **HD-013** and **BL-016**. No grant data was changed until the Human answered because AGENTS.md requires confirmation before encoding new amounts, deadlines, thresholds or eligibility rules. |
| HD-013 outcome | Human selected the recommended default (`default_1_2`): implement only Vinnova Test/demo SMF 2026 and Energimyndigheten CETPartnership 2026; leave LIFE/I3/Klimatklivet/Innovation Fund IF26 as watch/research backlog. T-021 is now IN_PROGRESS. |
| Next step | Implement T-021 data/tests/docs, then verify full local suite + TZ matrix. BL-014 still blocks GitHub green checks/merge signal until Human fixes Actions settings/quota and reruns PR #4. |

## 2026-09-06 — Arena session `01a0744e`: inventory complete; T-019 in PR #4

| Item | State |
|---|---|
| Branch / base | Fixed branch `arena/01a0744e-salesos-grants`, cut from `origin/main` = `0278e33` (PR #3 merge). Prior-session post-merge governance facts from `arena/01a071b9-salesos-grants` (`bb9f084`, `0f83571`) were cherry-picked here because they were not on this session branch. The user-mentioned local `b158a79` is not present in this clone/object DB; remote prior branch tip is `0f83571`. |
| Inventory | Mandatory read order completed (`docs/STATUS.md` → `TASKS.md` → `BLOCKERS.md` → `HUMAN-DECISIONS.md`; then `AGENTS.md`). `gh pr list` confirms PR #1/#2/#3 merged; `gh run list` confirms BL-014 still reproduces on `main` and branch pushes. |
| Local verification | `npm ci --silent && npm test` on `0278e33` + carried-forward governance: **node-test 50/50 pass / 0 fail / 0 todo** + legacy smoke green. |
| Register reconciliation | `TASKS.md` now marks PR #3 tasks DONE; active blockers reconciled to **BL-003, BL-007, BL-008, BL-013, BL-014**. HD-005 Q6, HD-006, HD-007, HD-008 remain Human-owned. BL-013 remains only for package shipping of `web/`; main-truth/asBool concerns are closed by PR #3. |
| Queue decision | BL-014 requires Human Actions/billing/settings/rerun. No VGR Q6 outcome is recorded. HD-006/HD-007 still block T-009/T-010. Therefore Human's queue order selected **T-019 (region scalar-string op)**. |
| T-019 result | Implemented in commit `c0fdb01`, pushed on `arena/01a0744e-salesos-grants`, PR #4 opened: https://gitlab.com/mattex-labs/salesos-grants/pull/4. `eq` now accepts strict string operands; VGR vouchers have hard `region === "Västra Götaland"` rules; Göteborg-area exclusion remains unencoded pending HD-005 Q6. |
| Verification after T-019 | `npm run build` ✅; `npm test --silent` ✅ **50/50 pass / 0 fail / 0 todo** + legacy smoke; TZ matrix ✅ UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney. GitHub push run `34003981054` and PR run `34003987317` both fail at 0 steps, confirming BL-014 still platform/repo-level. |
| Customer probe | Private profile restored from history (`b215e70:data/companies/formkok.example.json`) into gitignored `data/companies/private/formkok.json` because `origin/main:data/companies/formkok.example.json` no longer exists after T-008. Probe stays **11 eligible / 2 needs-review / 1 ineligible / 0 conditional** with `interreg-oks` as only ineligible. |
| 2026-09-06 follow-up (`fortsätt`) | Re-fetched `origin/main`/session branch: no Human-side merge or decision change. PR #4 remains OPEN/MERGEABLE but blocked by BL-014 zero-step checks. No READY implementation task remains: T-009 waits HD-006, T-010 waits HD-007, T-014/T-015/T-018 need host/security/product decisions, T-016/T-017 need prioritisation. HD-002 was expanded to explicitly carry BL-013(3) (`web/` package shipping) with default “keep package tight”. |
| 2026-09-06 follow-up (`kör nästa`) | Re-fetched remotes again: PR #4 still OPEN/MERGEABLE, `main` still `0278e33`. No next code task can be claimed under AGENTS/TASKS blockers. Additional BL-014 diagnostics: workflow `CI` is `active`; `/actions/permissions` is 403 to the integration; latest PR/push runs on `4382df7` (`34004531777`, `34004534379`) fail with six zero-step jobs and null check-run output. Logged and pushed. |
| 2026-09-06 follow-up (`nästa steg`) | Safe rerun probe attempted on latest PR run: `gh run rerun 34004770738 --failed` → refused: “run 34004770738 cannot be rerun; its workflow file may be broken”. This reconfirms BL-014 as Human-side Actions/settings/quota until a web-UI rerun works. No registry-unblocked task changed state. |

## 2026-09-06 — PR #3 MERGED (main `0278e33`) + CI-incident BL-014

| Item | State |
|---|---|
| PR #3 | **MERGED 2026-09-06 00:35 UTC** — 21 commits (governance, T-008, T-002, T-003, T-004, T-005, T-006, T-007, T-011, T-012 + PR #2-integration). Effekten på main: `asBool`-tvingningen borttagen (T-006-spec), strikt validator, geografiregeln, countIn/includesAny, geo.ts, `unknownSoftRules`, tvåspråkiga rekommendationer, T-007-katalog (14 poster), T-011/T-012-städningen — samt PR #2:s konsol/persistens/reminders/strategy/aid/outcomes bevarade. |
| Efter-verifiering av main-tip | `npm ci` + build rent, **node-test 50/50 pass**, legacy-smoke grön; `matchGrant(foundedYear 2023, distributedProfits 0)` → `is-no-profit` = `unknown` (inte tvingad). |
| **BL-014 (ny, OPEN)** | CI-run på main (`34001680508`) rött: 6/6 job dör ~2 s utan steg; rerun nekas ("workflow file may be broken"). A/B falsifierade content-teorin: byte-identisk YAML på branchen failar också sedan ~00:35 UTC → repo-/org-nivå (Actions policy/quota/runner); se BLOCKERS.md. Innehållet i main är verifierat grönt lokalt (50/50 + smoke + probe). Åtgärd = Human (Actions settings/billing + eventuell rerun); därefter HD-004 required checks. |
| Tasks | 19 definierade · **9 DONE via PR #3** (T-008, T-002, T-003, T-004, T-005, T-006, T-007 — Q6-underpunkt kvar hos Human, T-011, T-012) · T-001/T-013 DONE sen tidigare · BLOCKED: T-009 (HD-006), T-010 (HD-007), T-014…T-019 (varav 14/15/18 delvis levererade via PR #2) |

## 2026-09-05 (pm) — Arena session `01a071b9`: PR #1 merged; T-006/T-008 binding specs recorded; PR #2 triaged (BL-012/HD-011)

| Item | Value |
|---|---|
| Branch / HEAD | `arena/01a071b9-salesos-grants`, cut from `origin/main` = **`51596ad`** (merge of PR #1) |
| Verification (handoff step 1) | **PR #1 MERGED** 2026-09-05 04:03 UTC by Human → **T-013 DONE**, BL-011(b) ✔. Branch protection: API still 403 — cannot verify `protected=true`, treated as enabled per HD-010(4) (BL-011(a) open). `origin/main` tip authored by `GuyverX2` — **no new `agent@arena.local` commits on `main`** |
| Handoff note | Previous session's `docs/ai-development/NEXT-SESSION-BRIEF.md` (local commit `8b9cc62`) never reached GitHub → its §2/§3 were **recreated and re-verified in this session, now binding in `TASKS.md` under T-006 / T-008** |
| HD-005 | Rows **1–5 confirmed ✔** by Human → T-006 fact-unblocked (still needs T-005); T-007 gated only on Q6 (Human e-mails `foretagsfinansiering@vgregion.se` re Göteborg exclusion) |
| T-006 spec | Ops `countIn`/`includesAny` + named sets (`EU`, `EEA`, `EUROSTARS`, `HE_ASSOCIATED`, `INTERREG_OKS`, `ANY`), boolean `eq` (no 0/1 coercion), implicit `geography` rule, re-encoding map for all 8 `exists` rules, corrected probes **P-1…P-5** (Formkök delta: only `interreg-oks` → `ineligible`; Eurostars stays `eligible` — PL/LT/LV are Eurostars countries). Op names pre-agreed for T-005 |
| T-008 fixture | Canonical `data/companies/example-sme.json` spec + **5 stable status assertions** (verified 5/5 × 5 TZ × 2 `now` against engine @ `51596ad`) + must-not-assert list (no urgency, no `affarsutvecklingscheckar`, no follow-up-set asserts, no sv≡en, no scores, `>= 13` grants) |
| PR #2 | OPEN, untasked (`6792c41`): agent console + pipeline + deadline radar + web/ assets; overlaps T-002/T-006/T-008/T-010 unclaimed → **BL-012 / HD-011 OPEN** (recommend: hold, do not merge). Merging it would *not* re-land the reverted deploy script |
| Tasks | 19 defined (T-014…T-019 new, from the converted roadmap + D-12) · **9 REVIEW (T-008, T-002, T-003, T-004, T-005, T-006, T-007, T-011, T-012 — Arena impl. on explicit Human direction, all in PR #3)** · 8 BLOCKED (T-009 HD-006, T-010 HD-007, T-014…T-019 — varav T-014/T-015/T-018 delvis levererade i main via PR #2; T-007's Göteborg-exclusion sub-item still awaits HD-005 Q6) · 2 DONE (T-001, T-013) |
| **PR #2 integrerad** | **2026-09-06: Human merged PR #2 (`2e5e640`) trots HD-011-hold → PR #3 mergelöst med union: T-006-specen vinner (ingen `asBool`, strikt eq bevaras, geografi-regel + countIn + partsFor + unknownSoftRules), PR #2:s funktioner behållna (agents/web/persist/reminders/ics/strategy/aid/outcomes/checklists/static + 2 syntetiska profiler). Svit 50/50 + legacy-smoke grön × 5 TZ; kundprob 11/2/1/0. `main` bär `asBool` tills PR #3 merge:as — se BL-013. Full resolution-logg: TASKS.md §"Integrering av PR #2".** |
| T-003 evidence | `npm i github:GuyverX2/salesos-grants#<branch>` i scratchprojekt → `require('@salesos/grants')` OK (13 grants; `prepare` byggde `lib/`). Sandbox-anm.: codeload-nedladdning kräver `NODE_EXTRA_CA_CERTS` (e2b-proxy-CA); git+file:// bevisade samma mekanism offline |
| T-002 evidence | TZ loop `UTC · Europe/Stockholm · Pacific/Auckland · Etc/GMT-14 · Etc/GMT+12` → **26/26 green each**; P-5 ranking byte-identical (TZ=UTC); draft byte-identical for fixed `now`; D-8 assertion todo-marked, not locked in; **BL-002 CLOSED** |
| Pending Human | **Merge PR #3**, **HD-011** (PR #2), **HD-005 row 6** (VGR e-mail), HD-002, HD-006, HD-007, HD-008 |

### Routing for OpenClaw (next session) — from the handoff, confirmed

| Order | Task | Owner | Branch | Notes |
|---|---|---|---|---|
| **1** | **T-008** PII redaction + synthetic fixture | ~~OpenCode~~ **Arena impl.** (Human direction) | `arena/01a071b9-salesos-grants` (branch-locked, T-013 pattern) | **→ REVIEW in PR #3** (carries governance commit + T-008 commit); AC ticked with evidence in TASKS.md; Human review substitutes for Arena review |
| **2** | ~~**T-002**~~ → **REVIEW** | Arena impl. (Human direction) | `arena/01a071b9-salesos-grants` | in PR #3; AC evidence in TASKS.md |
| 3 | ~~T-003~~ → **REVIEW** | Arena impl. | `arena/01a071b9-salesos-grants` | i PR #3 (`cacd1d5`); git-install verifierad |
| 4 | ~~T-004~~ → **REVIEW** | Arena impl. (Human direction; se dep-undantaget i TASKS.md) | `arena/01a071b9-salesos-grants` | i PR #3 (`fc7b1cf`); push-run `33972942792` + PR-run `33972944685`: **6/6 gröna** + GitGuardian ✔. Kvar: Human markerar `build-test` required på `main` efter merge (HD-004) |
| 5 | ~~T-005~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | strikt validator + 11 negativa fixturer + dubblett-avvisning + T-006-ops accepterade; katalogen orörd (13/13); P-5 identisk mot `origin/main`; TZ-loop 42/42 × 5 |
| 6 | ~~T-006~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | geo.ts (EU/EEA/INTERREG_OKS/EUROSTARS-37/HE_ASSOCIATED-23/ANY), boolesk eq, countIn/includesAny, implicit geo-regel, unknownSoftRules, tvåspråkig recommendation; P-1..P-5 gröna; Formkök-probe = 9/3/1/0 exakt som korrigerad spec; TZ × 5 grön |
| 7 | ~~T-007~~ → **REVIEW** (Q6-underpunkt öppen) | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | D-8 fixad (opens 2026-10-12, TODO-test ersatt med riktiga assertioner), D-9 (1–10 M€), D-10 (fundingRate 0.6 + NO-not), D-11-split (affarsutvecklingscheckar → vgr-digitaliseringscheck + vgr-internationaliseringscheck, 13→14, Stockholm-fakta borta, **ingen Göteborg-exklusion kodad** — Q6 öppen), 1b-label "Max 10", 1c-åldersregel (gte 2016 + caveat), TRL 5→6 lämnat som Human-val; nytt fynd D-12 (region ej maskinellt prövbart); svit 49/0/0 × 5 TZ; Formkök = 11/2/1/0 |
| 8 | ~~T-012~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | 4 döda poster borta (serverts re-export + options, fmt lang-param, void lang, cli dummy company → computeUrgency direkt); index.ts-exportyta orörd; svit 49/0/0 |
| 9 | ~~T-011~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | D-3/D-6 stängda (README-kontrakt = validator = DATA-MODEL); VS Code-påstående 127.0.0.1:3100 → 0.0.0.0:3100 (verkligheten); roadmap-bullets → T-014…T-019 |
| 6 | T-006 (Codex) / T-007 | Codex / OpenCode | — | T-006 startbar efter PR #3-merge: bindande spec klar, validator tar de nya op:en. T-007 väntar även på HD-005 Q6 |
| 6 | T-006 (Codex) / T-007 | Codex / OpenCode | — | binding specs in TASKS.md; never concurrent with T-005; T-007 waits on HD-005 Q6 only for the exclusion encoding |

## 2026-09-05 (incident) — Arena: unreviewed pushes to `main` by an unregistered actor (BL-011 / HD-010)

| Item | Value |
|---|---|
| `origin/main` | `19cbd02` ← `32acea7` ← `75ea1c2`. Both new commits by `Arena Agent <agent@arena.local>` — **not this agent**, unsigned, no GitHub user; only `GuyverX2` has push rights |
| `32acea7` | `scripts/deploy-sidecar.sh` + systemd unit: claims localhost-only, **actually binds `0.0.0.0:3100`** (verified by running it). Pins `75ea1c2` incl. R-1/2/3/6/10 |
| `19cbd02` | `.vscode/` tooling + README section repeating the false `127.0.0.1` claim. Harmless otherwise |
| Action taken by Arena | BL-011 + HD-010 recorded; **T-013 revert commit prepared and verified** (tip of `arena/01a06e74-salesos-grants`, which is rebased onto `19cbd02`); **PR #1** https://gitlab.com/mattex-labs/salesos-grants/pull/1 opened for Human merge |
| **Merges frozen** | until HD-010 answered (who is the pusher; PR-only protection enabled) |
| Tasks | 13 defined · 3 READY (T-002, T-003, T-008 — may be *implemented* on task branches, not merged) · 1 REVIEW (T-013) · 1 DONE · 8 BLOCKED |
| Still pending Human | **HD-010 (critical)**, HD-002, HD-005, HD-006, HD-007, HD-008 |

### For the Human — status of the four steps

| # | Step | Status |
|---|---|---|
| 1 | Identify `agent@arena.local` | **Answered:** another agent tool the Human runs locally. Re-route it to `TASKS.md` (pending confirmation). |
| 2 | Branch protection on `main` | **Human enabling now.** Arena verifies `protected=true` via API before lifting the merge freeze. |
| 3 | Merge PR #1 (governance + revert) | **Human merges personally** (gate kept). CI green on 18/20 + GitGuardian. |
| 4 | Answer HD-010 | Q1/Q2/Q4 answered in-session; Q3 default accepted. |

## 2026-09-05 (earlier) — Arena, HD-009 decided; branch rebased onto new `main`

| Item | Value |
|---|---|
| Branch | `arena/01a06e74-salesos-grants`, **rebased onto `origin/main` = `75ea1c2`** (fast-forward-able; delta vs `main` = governance files only) |
| Decided | HD-009: force-push tooling retired; rebase; keep Node `>= 20.11` |
| Tasks | 12 defined · **3 READY** (T-002, T-003, T-008) · 1 DONE (T-001) · 8 BLOCKED |
| Blockers | 6 open · 4 closed (BL-001, BL-004, BL-006, BL-010) |
| Still pending Human | HD-002, **HD-005 (gates T-006/T-007)**, HD-006, HD-007, HD-008 |
| Build base for all new task branches | `origin/main` @ `75ea1c2` (or this branch's tip) — **never** `7141a6e` |

### Routing (OpenClaw, next session)

| Order | Task | Owner | Branch from `main` | Notes |
|---|---|---|---|---|
| 1 | T-002 TZ-safe deadlines + `node:test` harness | OpenCode | `task/T-002-tz-safe-deadlines` | Arena review. Uses `fileURLToPath` (already on `main`) — keep it. |
| 1 ∥ | T-008 PII redaction + synthetic fixture | OpenCode | `task/T-008-pii-redaction` | Introduces `data/companies/example-sme.json`; T-002's new test files must load *that*, not `formkok` — agree the filename before both start. |
| 2 | T-003 Node policy + `prepare` | OpenCode | `task/T-003-node-policy` | after T-002 merges (shared `package.json`) |
| 3 | T-004 amend CI | OpenCode | `task/T-004-ci` | after T-002 + T-003; then Human enables protection (HD-004) |
| 4 | T-005 validator | OpenCode | — | after T-002; agree new op names with Arena (BL-009) |
| 5 | T-006 (Codex) / T-007 | Codex / OpenCode | — | need HD-005; never concurrent with T-005 |

## 2026-09-05 (later) — Arena, Human decisions recorded; first tasks READY

| Item | Value |
|---|---|
| Branch / HEAD | `arena/01a06e74-salesos-grants` @ `4ca4d10` + this commit (pushed) |
| Decided | HD-000 (governance accepted), HD-001 (redact + synthetic fixture), HD-003 (Node `>= 20.11`), HD-004 (protection after T-004) |
| Tasks | 12 defined · **2 READY** (T-002, T-008) · 1 DONE (T-001) · 9 BLOCKED (T-003 re-blocked by HD-009) |
| Blockers | 7 open (incl. **BL-010: `main` history rewritten**) · 3 closed (BL-001, BL-004, BL-006) |
| Still pending Human | **HD-009 (urgent: `main` force-rewritten; rebase vs merge; Node 18 CI vs HD-003)**, HD-002, HD-005, HD-006, HD-007, HD-008 |
| `origin/main` | `75ea1c2` (root commit; = `7141a6e` tree + `.github/workflows/ci.yml` Node 18/20 + `fileURLToPath` test fix). CI on it: green (no TZ matrix, so BL-002 is masked) |

### ~~⚠️ Before anything else: HD-009~~ — resolved, see latest entry

### Routing instruction for OpenClaw (next session)

| Order | Task | Owner | Branch | Notes |
|---|---|---|---|---|
| 1 | T-002 TZ-safe deadlines + `node:test` harness | OpenCode | `task/T-002-tz-safe-deadlines` | unblocks T-005; review by Arena |
| 1 (parallel) | T-008 PII redaction + synthetic fixture | OpenCode | `task/T-008-pii-redaction` | disjoint files from T-002 except tests that read the fixture — coordinate: T-008 introduces the synthetic fixture, T-002 must not hard-code `formkok` in new test files |
| 2 | T-003 Node policy + `prepare` | OpenCode | `task/T-003-node-policy` | **after HD-009** and after T-002 merges (both edit `package.json`) |
| 3 | T-004 amend CI | OpenCode | `task/T-004-ci` | after HD-009, T-002, T-003; then Human flips protection (HD-004) |
| 4 | T-005 validator | OpenCode | — | after T-002 |
| 5 | T-006 engine (Codex) / T-007 data | Codex / OpenCode | — | need HD-005 first; never concurrent with T-005 (BL-009) |

## 2026-09-05 — Arena, governance bootstrap (T-001)

| Item | Value |
|---|---|
| Branch / HEAD audited | `arena/01a06e74-salesos-grants` @ `7141a6e` (= `main`) |
| Build | `npm ci && npm run build` ✅ (Node 22.22.3) |
| Tests | `node test/smoke.test.mjs` ✅ under `TZ=UTC`, `TZ=Europe/Stockholm` · ❌ under `TZ=Pacific/Auckland`, `TZ=Etc/GMT-14` (BL-002) |
| CI | none |
| Open PRs / issues | none |
| Governance | created this session: `AGENTS.md`, `TASKS.md`, `BLOCKERS.md`, `HUMAN-DECISIONS.md`, `docs/STATUS.md`, `docs/ai-development/MULTI_AGENT_WORKFLOW.md`, `.cursor/EXECUTION_STATUS.md`, audit record |
| Tasks | 12 defined · 0 READY · 1 REVIEW (T-001) · 11 BLOCKED |
| Blockers | 9 open (`BLOCKERS.md`) |
| Human decisions pending | HD-000 … HD-008 (`HUMAN-DECISIONS.md`) |

### What flips to READY once the Human answers

| Decision | Unblocks |
|---|---|
| HD-000 (ack) + HD-003 (Node policy) | **T-002** (TZ-safe deadlines + test harness), **T-003** |
| HD-001 | T-008 |
| HD-006 | T-009 |
| T-002 done | T-005 |
| HD-005 + T-005 done | T-006 (Codex), T-007 |

### Product state in one paragraph

Seeded prototype (v0.1.0): 13-grant bilingual catalog, rule engine, urgency, markdown draft
generator; library + HTTP + CLI over one core; zero runtime deps; smoke-tested. Known
correctness defects that reach customers: boolean rules never evaluate (R-1), geography ignored
(R-2), presence-only `exists` rules (R-3), TZ-dependent deadline math (R-10). Known content
issues: Eurostars deadline text (D-1), deadlines only in prose (D-2), customer PII shipped in
package (D-5). Full evidence: `docs/ai-development/audits/2026-09-05-arena-audit-01.md`.

### Next session (OpenClaw)

1. Check `HUMAN-DECISIONS.md` for outcomes; flip gated tasks per the table above.
2. If T-002 is READY: create worktree `task/T-002-tz-safe-deadlines`, assign OpenCode, copy the
   T-002 acceptance criteria into `.cursor/EXECUTION_STATUS.md`.
3. Do **not** start T-005 and T-006 in parallel (BL-009).

## 2026-09-16 — HD-014 DECIDED (B); ecosystem matrix review complete
- HD-014 status changed from OPEN/BLOCKED to DECIDED per Human selection (option B) — scope explicitly taken from `docs/design/salesos-host-contract.v1.md` (2026-09-07 / reviewed 2026-09-11); no invented vendors/hosts/DB/webhook choices.
- Implementation NOT started; reservations (feature flags, migrations if needed) and `INFRA-TARGET-HOST-VERIFY-001` must complete before any live wiring.
- All work stays on arena branch; no direct `main` merge; no data/grants/ edits; no cross-lane edits.
- Matrix review + HD-014 status note (`docs/HD-014-status-v1.md`) + matrix review (`docs/MATRIX-REVIEW-2026-09-16.md`) staged.
- Test baseline: 212 pass / 0 fail / 0 todo (verified across time zones).

## 2026-09-16 — Ecosystem Resume Matrix review (agent session arena/01a0a9fb)
- Source: SalesOS_Ecosystem_Resume_Matrix_2026-09-15_v4.xlsx (Drive file 1LTFMcXa_9K0zHLxog9vjmMIFqEveuat8, unchanged since Sep 15).
- Execution Queue checked (sequences 1–7); Lane Registry checked; Work Matrix row for salesos-grants verified.
- Assigned next task for this repo: WAIT-HD-014 (HUMAN / WAIT). No READY / CROSS-REPO / HOST task is unclaimed locally — all owned by their lanes.
- HD-014 status: still open, not DECIDED; no new PR/branch resolves it.
- Baseline verified: npm ci clean; npm test 212 / 0 / 0 (UTC, Stockholm, Auckland, NY).
- Report: docs/MATRIX-REVIEW-2026-09-16.md.
- Action: maintained stable wait-state; no invented work; no cross-lane edit.
- Next operator decision needed: HD-014 (host/CRM contract / webhooks / DNS IP policy).
