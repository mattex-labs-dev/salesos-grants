# Changelog — `@salesos/grants`

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
SemVer, with the deliberate rule that **`1.0.0` is not published until every release gate in
[`docs/RELEASE-PROCESS.md`](docs/RELEASE-PROCESS.md) is satisfied with evidence** — a `0.x`
version is an honest statement that recovery and deployment gates are still open.

## [Unreleased]

### Added

- **Container hardening checks and staged operator templates for ZBOOK (`#8`) and MATTEX (`#6`).**
  `scripts/ops/runner-isolation-check.cjs` accepts `--require-memory-limit`,
  `--require-pids-limit`, `--require-no-new-privs`, and `--require-dropped-caps` (`R-06`–`R-09`)
  against cgroup v2/v1 and `/proc/self/status`, matching `deploy/zbook-ci-runner.compose.example.yml`.
  Staged MATTEX systemd `--user` units in `deploy/mattex-offhost-age-pull/` prepare a rollbackable
  cutover to `/home/guyverx/backups/hel1/grants-encrypted` once key escrow and isolated production
  restore gates pass.
- **Governance, node-role, rollback rehearsal, and staged `age` off-host tooling (`#28`–`#34`,
  2026-11-01–2026-11-06).** Added `scripts/ops/rehearse-hel1-rollback.sh`,
  `scripts/decision-doc-gate.py`, `scripts/check_node_roles.py` (`MATTEX → ZBOOK → HEL1`),
  `DECISION-20261103-001`, and `scripts/ops/pull-grants-age-offhost.py` with unit and offline
  `age` restore integration tests.

### Fixed

- **Grant-id slug invariant and checklist-item id uniqueness (`src/catalog.ts`, `src/api/validation.ts`,
  `src/persist.ts`).** Catalog validation accepted any non-empty grant `id`, so a row with `/`,
  whitespace or control characters in its id would be listed everywhere yet unreachable at
  `GET /v1/grants/:id` (route segment), by console hash link, and polluted ICS `UID`s; `validateGrant`
  now enforces the same `/^[A-Za-z0-9_-]{1,128}$/` slug invariant `CompanyProfile.id` carries
  (all 22 shipped ids already conform; no catalog data changed). Checklist items are addressed by id
  (the console toggles by item id), but duplicate ids within one application were accepted, making
  items flip together; both the API payload validation and the runtime-state validation now reject
  duplicate checklist item ids.
- **RFC 5545 line folding in `.ics` exports and server-port boundary validation (`src/engine/ics.ts`,
  `src/api/server.ts`).** `toIcs()` folded no content lines, so long grant names/notes produced
  100+-octet lines that violate RFC 5545 §3.1 (75-octet limit) and can be rejected or truncated by
  strict calendar parsers; every line is now folded with single-space continuations without splitting
  an escape pair or a multi-byte UTF-8 character, and C0/DEL controls are stripped from text values.
  `startServer()` now validates the resolved port (the `port` option or `PORT`) as an integer
  0–65535 with an actionable error — previously `PORT=abc` surfaced Node's internal `listen()`
  message and `PORT=` silently bound an ephemeral port; the CLI `--port` contract is unchanged.
- **Application boundary, `null`-clearing eligibility invariant, static-asset containment, `.ics` CRLF
  escaping, CLI flag validation, and console pipeline sync (`src/`, `web/`).**
  1. Enforced URL-safe slug `CompanyProfile.id` (`/^[A-Za-z0-9_-]{1,128}$/`) in `requireProfileIdentity`,
     wired `POST /v1/companies` through `requireProfileIdentity` (returning `400` instead of `500`
     `RUNTIME_STATE_CORRUPT` on non-ISO `country` or blank `name`, and preventing persisted profiles
     unreachable at `/v1/companies/:id`), added onboarding `pattern` validation in `web/app.js`, and
     sanitized `Content-Disposition` filenames in `GET /v1/report`.
  2. Stripped explicitly `null`-cleared optional fields (`stripNullProfileFields` + `match.ts`
     `derived.revenueOrBalance` null guard + `PATCH /v1/applications/:id` `requestedSEK`/`notes` null
     support + `web/app.js` profile/pipeline form clearing) so clearing `revenue` and `balanceTotal`
     evaluates as `unknown` (`needs-review`), never `0 SEK` (`Unknown is never a silent pass`).
  3. Normalized `SALESOS_GRANTS_WEB_DIR` with `path.resolve()`, added `fs.realpathSync` containment
     against symlinks escaping `webRoot()`, and supported `HEAD` on static console routes without
     streaming response bodies.
  4. Escaped `\r\n` and `\r` alongside `\n` in `toIcs()` and stripped CR/LF control characters from
     `UID` and `URL` lines against RFC 5545 property injection.
  5. Hardened `src/cli.ts` to fail loudly (`exit 1`) on unknown subcommands, unknown flags, missing flag
     values, unsupported `--lang`, and out-of-range `--port`, and refreshed `/v1/orchestrate` on console
     pipeline status/delete mutations so the De Minimis headroom bar stays synchronized.
- **Rollback rehearsal `R9` marker/CLI alignment, Issue `#6` Gate #4 off-host alerting/freshness/retention,
  and `deploy/install-host.sh` post-install preflight guard.** Parameterized
  `scripts/ops/rehearse-hel1-rollback.sh` (`<base-dir> <candidate-dir>`, `--local`), verified
  `capabilities.hostAdapter === false`, and emitted `ROLLBACK_REHEARSAL_PASS` matching
  `release-readiness.mjs` `R9` (`T-RB-1`–`T-RB-3`). Extended `scripts/ops/pull-grants-age-offhost.py`
  and `deploy/mattex-offhost-age-pull/` with shell-free `alert-sink.cjs` alerting
  (`offhost_backup_failed`, `offhost_backup_stale`), `OnFailure=` unit wiring, offline
  `--check-local-freshness`, and fail-closed `--retain-keep` (`>= 7`) (`T-HOST-27`). Hardened
  `deploy/install-host.sh` and `scripts/ops/close-blockers-remote.mjs` to pass `node --` before
  `host-preflight.cjs ... --env-file` (preventing Node 22's built-in `--env-file` runtime flag from
  intercepting the argument), strip surrounding quotes, remove stale systemd drop-ins, support
  staged `--root` rehearsals, and fail closed when post-install `host-preflight.cjs` (`P-15`) fails
  (`T-INSTALL-5`); added `cap_drop: [ALL]` to `compose.production.yml`.
- **CI parity, silent-pass guard, and workflow SHA-pinning (`ci.yml`, `decision-documentation.yml`,
  `ci-local.sh`, `lint.mjs`).** Added `scripts/check_node_roles.py` and the 27 Python ops/backup
  tests (`test/test_*.py`) to `.github/workflows/ci.yml`, `scripts/ci-local.sh`, and `npm run verify`;
  fixed a silent-pass `job_failed=1` bug on `handoff-pack --check` in `scripts/ci-local.sh`
  (`T-PARITY-5`); SHA-pinned all GitHub Actions in `decision-documentation.yml` and enforced 40-char
  action SHA pins in `scripts/lint.mjs` (`T-PARITY-6`).
- **Operator handoff & governance documentation aligned with `MATTEX → ZBOOK → HEL1`.** Regenerated
  `docs/RESOLVE-BLOCKERS-GPT.md` (`T-HP-15`, `T-HP-16`) and reconciled `docs/BLOCKER-RESOLUTION.md`,
  `TASKS.md`, and `BLOCKERS.md` with ZBOOK container hardening (`#8`), HEL1 rollback evidence (`R9`),
  staged MATTEX `age` off-host units (`#6`), and added `docs/catalog/FRESHNESS-REVIEW-20261112.md`
  for the 6 closed 2026 catalog windows without altering `data/grants/*.json`.
- **Parallel `node --test` race in `check-package-boundary.mjs` (`T-PKG-8`).** Running `npm pack --dry-run`
  in the live working tree caused npm 10 to execute `"prepare": "npm run build"` (`tsc`) in place,
  truncating and rewriting `lib/**/*.js` while sibling test workers imported `lib/*`. `check-package-boundary.mjs`
  now stages into an isolated temporary directory before invoking `npm pack --dry-run --json`, and
  `T-PKG-8` asserts that `lib/index.js` `mtimeMs` is untouched.
- **Ceremony alert-proof and evidence seam (`backup-run.cjs` ↔ `close-blockers-remote.mjs` ↔
  `blocker-status.mjs`).** `backup-run.cjs`, `freshness-check.cjs`, `backup-retention.cjs`,
  `verify-remote.cjs`, and `unit-failure-alert.cjs` now emit `ALERT_DELIVERED {...,"delivered":true}`
  when `--alert-command` exits `0`. `close-blockers-remote.mjs` requires `"delivered":true` on the
  induced-failure step, preserves full multi-line step output into `docs/evidence/*`, validates
  `--runner-user`, and switches to the runner account via `sudo -n -u` (`T-CL-9c`, `T-RI-7`, `T-RI-8`).
- **`release-readiness.mjs` wired to real branch-protection payloads and `docs/evidence/*` (`R3`,
  `R5`–`R9`).** `readBranchProtection()` parses `required_status_checks.contexts` and distinguishes
  `403` missing `Administration` permission from plan limits; `collectHostEvidence()` reads
  `host-restore-drill.txt`, `host-alert-proof.txt`, `escrow-*.txt`, `host-staging-smoke.txt`, and
  `host-rollback.txt` (`ROLLBACK_REHEARSAL_PASS`) (`T-RR-14`, `T-RR-15`).
- **Off-host `age` puller defence-in-depth (`pull-grants-age-offhost.py`, `#6`).** Bounded SSH
  control-command stdout (`MAX_CONTROL_BYTES = 1 MiB`), added `--` after `sudo -n`, refused
  ancestor symlinks on `destination`, and verified directory permissions via `O_DIRECTORY | O_NOFOLLOW`
  + `os.fstat()`.

### Fixed

- **A test measured the shared temp root, so it failed whenever a neighbour was running —
  one job of six on `main` went red on code that was green everywhere else.**
  `T-DRILL-3` asserted that the restore drill leaves no workspace behind by counting
  `grants-restore-drill-*` in `os.tmpdir()` before and after the run. `node --test` runs
  test *files* in parallel and several files run the drill, so the count measured other
  files' in-flight workspaces and failed with `3 !== 1` while the drill had cleaned up
  correctly. The assertion was right and its scope was wrong: the child now gets its own
  `TMPDIR` and the test reads that directory (`deepEqual(left, [])`), which is stricter
  about this run and indifferent to its neighbours. Reproduced first by running six suites
  concurrently — it failed 6/6 — then 6/6 green after the change. `T-HYG-1` now fails the
  build on any test that reads the shared temp root, and `T-HYG-2` proves the detector is
  not vacuous.

- **The handoff pack described seven of the eight steps the ceremony runs, and claimed
  one command closes three blockers.** The step table was generated from `remoteSteps`,
  which is only the SSH half: the staging smoke runs locally and its artifact
  (`docs/evidence/host-staging-smoke.txt`) is required for `BL-020` all the same, so the
  last step of the run was absent from the document describing the run. The pack also
  said `BL-014`, `BL-019` and `BL-020` are "all closed by the same command" — `BL-019`
  closes on a green `image.yml` run after the docker fix, and nothing in the ceremony can
  produce that. Both came from the same place: prose stating what the code does instead of
  being derived from it. `ceremonyPlan()` now returns both halves and the table is built
  from it, with a `Körs på` column; the `BL-019` exception is stated where the claim was
  (`T-HP-13`, `T-HP-14`).

- **The escrow evidence contract demanded filenames that nothing in the repository
  writes, so a ceremony that succeeded in every respect would still report `BL-020`
  OPEN.** `blocker-status.mjs` looked for a fixed `escrow-custodian-a.txt` /
  `escrow-custodian-b.txt` pair, while `close-blockers-remote.mjs` names each file after
  the `--custodian name=path` it was given — and `docs/RESOLVE-BLOCKERS-GPT.md` tells the
  operator to use `alice` and `bob`. Each half had a test that agreed with itself, so
  neither could see the seam: the writer's test asserted `escrow-alice.txt`, the reader's
  fixture was named `escrow-custodian-a.txt`. The reader now **discovers**
  `escrow-<custodian>.txt` and requires the filename to agree with the `custodian=` line
  inside it, which is stricter rather than looser: a transcript copied under a second
  name is reported by name and still counts once. `T-CL-9b` runs the writer's real output
  into the reader — the test that would have caught this — alongside `T-BS-8b..8e` for
  arbitrary names, self-contradicting files, copies and unrelated files in the directory.

- **`BL-003` was mis-diagnosed, and the record now says so.** It claimed branch
  protection was "not part of this plan". It is not: the classic protection API answers
  `403 Resource not accessible by integration` — a credential lacking Administration,
  which a repository admin can fix today — while only `/rulesets` answers
  `403 Upgrade to GitHub Pro` (that one is the plan). Two 403s with opposite remedies, and
  the difference had never been read off the response. The compensating local gate is
  unchanged; its justification is corrected, and `npm run release:readiness` flips **R3**
  to `VERIFIED` the moment the setting exists, with no code change.

- **`ReadWritePaths=${GRANTS_SNAPSHOT_DIR}` was ignored by systemd, so the backup
  would have failed with `EROFS` on a correctly hardened host.** Variables are expanded
  in `ExecStart` but not in path directives; the unit logs `path is not absolute,
  ignoring` and continues under `ProtectSystem=strict`. Caught by running the real
  `systemd-analyze verify` against the units rather than reading them. Each unit now
  carries the literal default, the installer generates a `10-paths.conf` drop-in when
  `GRANTS_SNAPSHOT_DIR` differs, and three guards prevent a recurrence: `T-HOST-17`
  (real parser over every unit), `T-HOST-18` (no `${` in a path directive) and
  preflight `P-15` (the resolved literal covers the snapshot directory on the
  installed host). Preflight `P-14` covers the equally hard-coded `/usr/bin/node`.

### Fixed

- **A destructive flag depended on syntax systemd does not implement.** The retention
  unit used `/bin/sh -c` with `${GRANTS_RETENTION_APPLY:+--apply}` — POSIX parameter
  expansion, where systemd's parser understands only `$VAR`/`${VAR}`. Whether the
  flag that permits deletion reached the command was therefore undefined behaviour.
  All units now exec `node` directly with **zero** shell invocations; opting in is an
  explicit drop-in (`20-apply.conf`) that the installer writes only when
  `GRANTS_RETENTION_APPLY` is set, so the installed unit is a dry run by construction.
  `T-HOST-3` now permits no shell exception at all, and `T-HOST-6` fails if a
  `${VAR:` form reappears.

### Added

- **`npm run handoff`** (`scripts/ops/handoff-pack.mjs`) — generates
  [`docs/RESOLVE-BLOCKERS-GPT.md`](docs/RESOLVE-BLOCKERS-GPT.md), the instructions for
  whoever has the credential and the host route this environment lacks. It is
  **generated from the code**: the six required contexts come from `ci.yml` through the
  merge gate, the evidence files from the blocker checker's contract, and the ceremony
  steps from the command that actually runs them. `npm run handoff -- --check` fails on
  drift and now runs in both `ci.yml` and `scripts/ci-local.sh` — an instruction written
  by hand has the same failure mode as every other document in this repository, and it
  fails worse because the reader cannot see the discrepancy.

- **`npm run evidence:runner`** (`scripts/ops/runner-isolation-check.cjs`) — closes `BL-014`
  for real. The blocker had been "unverified" since 2026-10-29, and the resolution doc
  told the operator to record `docs/evidence/runner-isolation.txt` — a file **nothing
  read**, so the work could never close anything. The operator now declares what
  "isolated" means (`--expect-user`, `--forbid-port`); the tool verifies it and prints
  `RUNNER_ISOLATION_PASS` with the facts only when the expectations hold, and
  `npm run blockers` flips `BL-014` to `SOLVED` from that file. Docker-group membership
  is a **warning**, not a failure: it is root-equivalent, but it is also the documented
  fix for `BL-019`, and a tool that fails on it would force a choice between two
  blockers. The listener parser accepts several `ss` dialects, because reporting "no
  listeners" after a column change would be the most dangerous possible bug in an
  isolation check.
- **Staging smoke tested against a real server** (`test/staging-smoke-live.test.mjs`).
  The previous tests proved the checks reason correctly about *stubbed* responses; only
  a real instance proves they are aimed at routes that exist. The server runs in a child
  process — the first attempt kept it in-process and `spawnSync` blocked the event loop,
  so every check timed out.

- **`npm run blockers:close`** (`scripts/ops/close-blockers-remote.mjs`) — the host
  ceremony as one audited command: preflight → install (opt-in) → a real backup run →
  authentication of the newest **real** archive → restore drill → an induced failure
  that must reach the real sink → staging smoke. Dry run by default, stops at the first
  failure, and writes an evidence file **only** from output it captured — a failed step
  writes nothing. The induced failure points at an absent key path rather than deleting
  the real key, and escrow transcripts are consumed with the custodian's name checked
  (`T-CL-11`) and refused if one file is offered for two custodians (`T-CL-12`).
- **`npm run smoke:staging`** (`scripts/ops/staging-smoke.mjs`) — nine checks against a
  running instance (liveness, readiness, aggregate health, authenticated `/v1/contract`,
  fail-closed `/v1/*` with no key and a wrong key, security headers, non-wildcard CORS,
  a well-formed 404). It is the producer of the `STAGING_SMOKE_PASS` marker that the
  evidence contract required but nothing could generate. Verified against a real local
  server, not only a stub.

- **`npm run blockers`** (`scripts/ops/blocker-status.mjs` + `scripts/ops/github-probe.mjs`)
  — every open `BLOCKERS.md` entry is now evaluated against live evidence instead of
  re-asserted. Three states: `SOLVED` / `OPEN` (with the exact closing action) /
  `UNKNOWN` (this environment cannot see the evidence, which is never a pass). Exit
  code 0 only when all are solved.
- **A documented evidence contract for the host half** (`docs/evidence/`): five files
  with required markers, which `npm run blockers` reads before it will close `BL-020`.
  "Attach the transcript" is an instruction that gets skipped; a path a program checks
  is not.

- **`scripts/ops/release-readiness.mjs`** (`npm run release:readiness`) — the R1–R10 gate
  table in `docs/RELEASE-PROCESS.md` is no longer maintained by hand. Each gate is
  evaluated against its artifact and reports `VERIFIED` / `UNVERIFIED` / `BLOCKED`, with
  exit 1 meaning NO-GO. `BLOCKED` (cannot see the artifact) is never folded into
  `UNVERIFIED` (checked and not met) and is never a pass; an evaluator that throws is
  `BLOCKED` as well. R2 reuses the merge gate's check-run logic instead of re-implementing
  it, R10 refuses a premature `1.0.0` or a tag that outruns the gates, and the six
  host-dependent gates stay blocked with their reason attached rather than being described
  as done. Current result on `main`: `RELEASE_NO_GO — 2 verified, 2 unverified, 6 blocked`.

- **The installation layer for the backup jobs** — the part `BL-020` recorded as
  missing while the scripts were already finished. `deploy/systemd/` now carries the
  three timer/service pairs, the `OnFailure` handler and `backup.env.example`;
  `deploy/install-host.sh` is a dry-run-by-default installer that refuses to proceed
  when `scripts/ops/host-preflight.cjs` reports a failure. `--apply` installs but does
  **not** enable: on a host with no key an enabled timer only produces nightly failures,
  which is the appearance-of-a-backup failure mode that hid the 2026-10-23 incident.
  Units exec `node` directly (no shell, so the concatenated-filename bug cannot recur),
  run as an unprivileged user with `ProtectSystem=strict`, and the freshness job has no
  access to the key by design.
- **`scripts/ops/alert-sink.cjs`** — an installable sink rather than a two-line
  example "anything works" fragment: validates the event (a malformed alert exits 1
  instead of vanishing), redacts secret-looking values recursively before anything is
  written or forwarded, appends to a 0600 JSONL file without ever truncating, and
  forwards at or above a severity floor without losing the local record on failure.
- **`scripts/ops/escrow-verify.cjs`** — turns "the key is escrowed" from an assertion
  into a demonstration: one custodian's copy must open an archive produced by the
  primary key, with the bytes still matching the manifest. Refuses a non-32-byte key,
  a key that does not decrypt, an unmanaged archive, or altered bytes; reports a
  group-readable custodian copy as a warning and verifies through a private copy,
  because a mount umask is a finding rather than a recoverability problem.
- **`scripts/ops/unit-failure-alert.cjs`** — builds the `unit_failed` event in
  JavaScript so the `OnFailure` path needs no shell pipeline.
- **Unit-execution rehearsal** (`T-HOST-21`…`T-HOST-26`): the previous tests asserted
  that a unit *looked* correct, and both defects found in this layer lived in the gap
  between looking correct and doing the job. Each unit's real `ExecStart` is now
  parsed the way systemd parses it and executed against a staged host: the backup
  produces a verified archive, freshness flips to failing when the manifest is aged,
  the installed retention unit cannot delete, and an induced failure reaches the real
  alert sink. The sandbox itself (`ProtectSystem`, user separation) is **not** covered
  by this and is not claimed to be.
- **`scripts/ops/host-preflight.cjs`** — 16 host checks (key length/mode/placeholder,
  directories, environment, unit installation, timer enablement, build present, alert
  command executable, docker daemon) with `--root PREFIX` so the checklist can be
  rehearsed against a synthetic layout instead of only on the one host where a mistake
  matters. `FAIL` blocks; `WARN` does not.

- **Merge gate replaces the unavailable branch protection** (`BL-003`, Human direction
  2026-10-29: *"resolve this locally"*). Branch protection is not part of this plan and
  `/branches/main/protection` returns 403, which is how PR #11 came to be merged 91
  seconds after its CI failed. `scripts/ops/merge-gate.mjs` closes the gap by
  verification: it derives the six `build-test (node, tz)` contexts from `ci.yml` and
  refuses a merge unless all six are `success` on the pull request's **current head
  commit**. Stale evidence, missing rows, duplicated rows, queued or skipped jobs and
  unrelated red jobs all fail closed; an unreadable response is `BLOCKED`, never `PASS`.
  `scripts/ops/push-guard.mjs` and the `pre-push` hook additionally refuse direct pushes
  to `main`. Both are tested (21 tests) and were exercised against the live API — see
  [`docs/MERGE-GATE.md`](docs/MERGE-GATE.md), which also states what they *cannot* stop.

- **Operable backup path** (`scripts/ops/`), closing the codeable half of the recovery
  findings from the 2026-10-29 audit:
  - `remote-enumeration.cjs` — NUL-delimited parsing with strict per-name validation. The
    2026-10-23 incident signature (two archive names concatenated into one path) is
    rejected rather than repaired.
  - `backup-run.cjs` — one command for a timer: create **and verify** an AES-256-GCM
    snapshot, write a manifest (record counts, bytes, SHA-256, timestamp), refuse a
    placeholder key, never overwrite an existing archive.
  - `verify-remote.cjs` — prove an off-host archive list is authentic, unaltered
    (manifest size + SHA-256), decryptable and populated.
  - `freshness-check.cjs` — fail when the newest backup is stale, missing, corrupt or
    future-dated (the missing-run detector).
  - `restore-drill.cjs` — populated synthetic restore with six negative controls
    (tampered ciphertext, wrong key, dropped record, no plaintext, no overwrite,
    empty runtime refused).
  - `backup-retention.cjs` — an applied retention policy (keep newest N and/or N
    days), dry-run by default, which never deletes the newest archive, never
    deletes one whose bytes no longer match the manifest, and refuses to run
    against a directory it does not manage.
  - Structured `ALERT` events on every failure path, to stderr always and to an
    operator-supplied `--alert-command` sink.
- `docs/RUNTIME-BACKUP-OPERATIONS.md` — systemd units, alert sink, verification, restore
  and drill runbook.
- `.github/workflows/image.yml` — container build and smoke: non-root assertion, no secrets
  in image history, no `test/`/`docs/`/`src/` in the runtime layer, probe and `x-api-key`
  checks, an in-container assertion that the image **refuses to start** without the public
  controls, and `docker compose config` topology validation.
- `CHANGELOG.md`, `docs/RELEASE-PROCESS.md`.

### Changed

- **CI trigger narrowed.** `on.push` no longer runs on every branch, which previously
  executed arbitrary branch code on the self-hosted runner while its isolation was still
  unverified. Pushes now run for `main` and `v*` tags; branches keep signal via
  `pull_request`.
- **CI coverage of two previously CI-invisible checks**: the npm package boundary and the
  populated restore drill on the Node 22 / UTC leg, so a merge carries
  `RESTORE_DRILL_PASS` in its own logs.
- **`scripts/check-package-boundary.mjs`** is now the single implementation of the
  packaging rule, called from both `ci.yml` and `scripts/ci-local.sh`; the previous
  inline copy in the workflow and the missing copy in the local matrix are gone.
- **`test/ci-parity.test.mjs` makes the drift impossible instead of merely documented.** The script's
  header claimed "the two cannot drift silently"; nothing enforced it, so they did. The test now
  fails when a CI step has no local equivalent, when the Node 22 / UTC gating diverges, when the
  workflow trigger is widened again, or when a step is made allow-failure. Verified against a
  deliberately reverted script: it fails with the exact missing step named.
- **`scripts/ci-local.sh` mirrors `ci.yml` again.** It hardcodes the step order, so the
  two new CI steps had silently diverged from the local matrix — a local PASS would not
  have meant what it claimed. Verified: 6/6 jobs, 401 tests, identical TAP across
  Node 20/22 and three timezones.
- `compose.production.yml` healthcheck now probes `/health/ready` (catalog and runtime
  state loaded) instead of `/health/live`, and sets `no-new-privileges`.
- `BLOCKERS.md` corrected against evidence: BL-014's runner-availability half is closed
  with run ids; BL-003 narrowed to the admin-only remainder; **BL-019** (docker daemon
  unreachable for the runner user) and **BL-020** (operated backup not yet installed)
  added.

### Fixed

- Off-host backup enumeration could concatenate two filenames into a single path and then
  "succeed" against an archive it never actually verified (issue #6).

### Fixed

- `scripts/ci-local.sh` had drifted from `ci.yml` after the previous change, because it
  duplicates the step list. It now runs the same nine steps.

### Not yet done — tracked, not hidden

- Backup timers are not installed on any host, no alert sink is wired, no key escrow
  exists and no drill has run against a real runtime volume (`BL-020`).
- The container image has not been built anywhere: the CI runner has the docker CLI but no
  daemon access (`BL-019`).
- Required status checks are still unconfigured; `main` protection is unverifiable with the
  integration token (`BL-003`).

## [0.3.0] — prior state at the 2026-10-29 audit baseline

Baseline commit `5fa6d1f5f33c94a592608388ec24aeff417a9052`. 348 tests, coverage
95.27 / 85.35 / 93.73, CI 6/6 green on `grants-zbook-isolated-02`. No git tags existed
before this changelog was introduced, so this entry is descriptive rather than a tag
reference.
