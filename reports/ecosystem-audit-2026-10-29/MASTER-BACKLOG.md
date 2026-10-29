# MASTER BACKLOG

All outstanding work, evidence-linked, no duplicates. Existing `TASKS.md` tasks that are `DONE` are **not reopened** (53 DONE, 4 BLOCKED, 2 DEFERRED of 59 task rows — verified by parsing `TASKS.md`).

Field key: **P** priority · **ED** effort in engineering days · **Cx** complexity (1 low – 5 high) · **Risk** · **Agent** recommended specialisation · **Par** parallelisable · **Gate** release-gate relevance.

## Priority definitions applied

- **P0** security, data integrity, deployment blocker, unsafe recovery, broken auth.
- **P1** required for launch: core workflow, essential integration, reliable CI, required UI, operational monitoring.
- **P2** important improvements.
- **P3** future/optional.

---

## A. Governance and truth-maintenance

### `G-T01` — Refresh stale blocker and status registers · **P1**
| | |
|---|---|
| Problem | `BLOCKERS.md`, `TASKS.md`, `docs/STATUS.md` and the `scripts/ci-local.sh` header all state that no hosted CI run has verified runner availability. Evidence contradicts this: runs since 2026-10-25, latest `40798658162` with **6/6 jobs SUCCESS** on runner `grants-zbook-isolated-02` (2026-10-29T01:22:20Z). BL-014's stated unblock condition ("if all six matrix jobs pass…") is therefore half satisfied. |
| Evidence | `gh run list` (54 runs); `gh api .../runs/40798658162/jobs` → runner names present; `BLOCKERS.md` BL-014 text; `TASKS.md` header; `docs/STATUS.md` 2026-10-10 entry |
| Expected | BL-014 split: runner-availability half → CLOSED with run ids; required-check half → remains BL-003 (API 403). Correct the four stale texts. Record merge SHAs for squash-merged PRs so ancestry never re-triggers a false blocker (BL-017 class). |
| Acceptance | No document claims "no hosted run" that is contradicted by a green run; each closed claim carries a run id + date; BL-003 explicitly retains only the admin/required-check remainder |
| Tests | none (documentation) — but a diff review by Arena |
| Deps / blocking | none · blocks nothing technically, blocks *trust* |
| ED · Cx · Risk | 0.3 · 1 · low |
| Agent · Par | Arena · yes |
| Milestone · Gate | M0 · improves R3 evidence quality |

### `G-T02` — Reconcile open issues with observed facts · **P1**
| | |
|---|---|
| Problem | Issue #8 ("no registered self-hosted runner") is factually superseded for its functional gates 3–4 but its isolation gates 1–2 remain unverified. Issue #6's incident is open and correctly so. |
| Expected | Narrow #8 to "verify runner isolation properties" with the run evidence attached; leave #6 open until `G-T04`–`G-T07`, `G-T10` close |
| Acceptance | #8 no longer asserts a false present-tense fact; #6 references the closing tasks |
| ED · Cx · Risk | 0.2 · 1 · low · Agent Arena · Par yes · Milestone M0 |

### `G-T13` — Harvest orphaned planning doc; retire 14 zero-content branches · **P2**
| | |
|---|---|
| Problem | `docs/PRODUCTION-TODO.md` exists **only** on `arena/01a0f67b-salesos-grants`. 14 of 15 non-main branches carry **0 unique files** vs `main`, creating decoys for every future agent and the temptation that caused incident BL-017. |
| Evidence | `git diff --name-status origin/main origin/<b> --diff-filter=A` per branch → 0 files, except 01a0f67b (1 file) and feat/official-grants-sources (6 files, PR #12) |
| Expected | Harvest the doc (updating its stale BL-014 section), then archive-tag + delete per `branch-and-merge-plan.md` §4 |
| Acceptance | ≤2 non-main branches remain besides PR #12; every deleted branch has an `archive/*` tag |
| Tests | n/a · Deps: human approval · ED 0.5 · Cx 2 · Risk **medium** (deletion) |
| Agent Arena (human-approved) · Par yes · Milestone M2 |

---

## B. P0 — Data integrity and recovery

### `G-T04` — Repair off-host backup enumeration; fail closed on bad source · **P0**
| | |
|---|---|
| Problem | `grants-hel1-offhost-backup.timer` **failed** 2026-10-23 (`ExecMainStatus=1`). Root cause: SSH/`find -printf` argument handling concatenated two filenames into one path (`...20261021...tar.gzgrants-runtime-20261022...tar.gz`), so the remote SHA-256 verification had no valid file. The enumeration lives outside source control and has never been tested. |
| Evidence | Issue #6 body; `docs/RUNTIME-RECOVERY.md` §"Legacy off-host archive incident"; journal excerpt quoted in #6 |
| Expected | Replace ad-hoc remote enumeration with a source-controlled, tested helper using null-delimited output or a fixed allowlist; reject malformed/concatenated entries; fail closed when the source SHA cannot be fetched; no plaintext sensitive archive to an unapproved destination |
| Acceptance | Concatenated-name case reproduces the old bug as a **failing test**, then passes; empty output → explicit failure not silent success; SHA mismatch → non-zero exit; helper has unit tests and runs under `scripts/ci-local.sh` |
| Tests | unit: concatenated names, empty find output, missing file, SHA mismatch, path with spaces/newlines; integration: dry-run against a temp dir |
| Deps: none · Blocks: G-T05, G-T06, G-T07 · ED 1.0–1.5 · Cx 3 · Risk med |
| Agent **Codex** (escalation: shell/SSH quoting, data integrity) · Par yes (independent of Track B) · Milestone **M1** · **Gate B1** |

### `G-T05` — Use the encrypted snapshot format in the scheduled path · **P0**
| | |
|---|---|
| Problem | The scheduler tars the runtime directory. Consequence demonstrated: three **118-byte** archives containing only `runtime/` and zero state files — reported as "PASS". The repository already has a correct primitive (`scripts/runtime-snapshot.cjs`: AES-256-GCM, 0600 key in 0700 dir, atomic no-clobber publish, authenticated verify) that the scheduler does not use. |
| Evidence | Issue #6 (archive sizes, contents); `scripts/runtime-snapshot.cjs`; `docs/RUNTIME-RECOVERY.md`; `test/runtime-snapshot.test.mjs` 7/7 pass |
| Expected | Scheduled path invokes create/verify with the key file; directory-only or empty archives are rejected unless `--allow-empty` is explicit; manifest records counts + SHA |
| Acceptance | An empty runtime without `--allow-empty` **fails loudly**; a populated synthetic runtime produces a verifiable encrypted archive; no plaintext tar of runtime state is produced anymore |
| Tests | empty-runtime rejection; populated round-trip; tampered ciphertext rejection; wrong key rejection |
| Deps G-T04 · Blocks G-T06, G-T07 · ED 0.5–1.0 · Cx 2 · Risk med |
| Agent OpenCode · Par no (serial after G-T04) · Milestone **M1** · **Gate B1** |

### `G-T06` — Populated-state restore drill · **P0**
| | |
|---|---|
| Problem | **No populated restore has ever been demonstrated.** Issue #3 says explicitly that the empty-state tar "does not demonstrate restore of populated company/application/webhook/dispatch records". Every claim of data safety currently rests on unit tests of the primitive, which the master prompt forbids ("do not infer production safety from isolated tests"). |
| Evidence | Issue #3 §"Proposed safe gate" item 2; `docs/RUNTIME-RECOVERY.md` "Production approval still required" |
| Expected | `scripts/ops/restore-drill.cjs` + runbook: build a populated **synthetic** runtime (companies, applications, webhooks, dispatch log), snapshot, verify, restore into a **new** directory, assert identical record counts and content hashes; repeat for corruption and wrong-key paths |
| Acceptance | Drill log shows identical counts for all four collections; corrupted snapshot rejected; wrong key rejected; restore never overwrites live state; drill is repeatable by a second operator from the runbook alone |
| Tests | drill script itself is tested; a negative control proves the drill *fails* when a record is dropped |
| Deps G-T05 · Blocks G-T10, M4 RC · ED 1.0–1.5 · Cx 3 · Risk **high** (it may expose a format defect) |
| Agent **Codex** · Par no · Milestone **M1** · **Gate B1** |

### `G-T07` — Backup alerting and freshness monitoring · **P0**
| | |
|---|---|
| Problem | The 2026-10-23 timer failure was **silent**, and earlier runs reported false-green with 118-byte archives. Nothing in any environment alerted. Without this, every future backup failure is invisible again. |
| Evidence | Issue #6: "Earlier timer output claimed success for a 118-byte archive"; repo contains no alerting configuration |
| Expected | Emit success/failure events to an alerting sink; detect a missing run (no success within cycle); assert archive size/freshness/record counts; alert on any deviation |
| Acceptance | A **deliberately induced** failure raises an alert within one cycle; a skipped run is detected; a too-small archive is detected; alert path documented in the runbook |
| Tests | failure-injection test on the alerting path; missing-run detection test |
| Deps G-T05 · blocks nothing formally but MUST precede retiring the old timer (C2) · ED 1.0–2.0 · Cx 3 · Risk med |
| Agent OpenCode (+ human to wire the sink) · Par yes · Milestone **M1** · **Gate B2** |

### `G-T10` — Snapshot key escrow and rotation · **P0**
| | |
|---|---|
| Problem | `docs/RUNTIME-RECOVERY.md`: "secure offsite key escrow with separate access controls is mandatory before production adoption" — and it does not exist. Key loss = permanent, unrecoverable loss of all customer/application data, because the ciphertext is AES-256-GCM with no other recovery path. |
| Evidence | `docs/RUNTIME-RECOVERY.md` security properties + production approval list |
| Expected | Two-custodian offline escrow procedure; documented rotation; restore test performed **using only the escrowed key** |
| Acceptance | A restore succeeds on a machine that has never seen the original key, using only escrow material; rotation produces a new key without losing restorability of old archives; procedure reviewed by both custodians |
| Tests | restore-from-escrow drill; post-rotation old-archive restore |
| Deps G-T06 · Blocks M4 RC · ED 1.0 · Cx 3 · Risk **high** (calendar-bound, two people) |
| Agent Human-led, Codex assists · Par partial (start during G-T06) · Milestone **M1** · **Gate B6** |

---

## C. P1 — CI/CD and deployment

### `G-T03` — Runner isolation verification and required checks · **P1**
| | |
|---|---|
| Problem | (a) `main` protection is **unverifiable** (API 403), and PR #11 was merged **91 s after its CI failed** — proof there is no enforced required-check gate. (b) Runner `grants-zbook-isolated-02` demonstrably executes PR code, but its isolation (separate identity, no shared keys, no host Docker socket, cleanup, limits) is unverified; `ci.yml` additionally triggers on **every push to every branch**. |
| Evidence | `gh run list` failures 40560206393/40560237286 followed by merge at 18:29:58Z; `gh api .../branches/main/protection` → 403; `gh api .../actions/runners` → 403; `ci.yml` `on: push` with no branch filter |
| Expected | Privileged identity verifies isolation and registers the six `build-test (node, tz)` contexts as required, enables "require up-to-date branch" and "dismiss stale approvals", blocks force-push/direct push; narrow `on: push` to `branches: [main]` + tags |
| Acceptance | A PR with a red check **cannot** be merged (tested by attempting it); runner isolation properties each evidenced; workflow trigger narrowed |
| Tests | negative test: red PR merge attempt is blocked |
| Deps: privileged identity (`X-04`) · Blocks trust in every merge · ED 0.5 (privileged) + 0.2 (workflow narrowing) · Cx 2 · Risk med |
| Agent **Human/admin** · Par yes · Milestone **M1** · **Gate B4** |

### `G-T08` — Container build and image smoke in CI + rollback doc · **P1**
| | |
|---|---|
| Problem | The `Dockerfile` is well-written but **has never been built** — `ci.yml` contains no docker step, and no Docker exists in this audit environment. `compose.production.yml` has never been validated. No image digest is retained, so rollback is impossible in practice. |
| Evidence | `ci.yml` step list; `Dockerfile`; `compose.production.yml`; `which docker` → not found |
| Expected | CI job: build image, run as non-root, assert `/health/live` + `/health/ready` 200 and `/v1/grants` 401/200, `docker compose config` validation, record digest; document rollback by digest |
| Acceptance | Image smoke green in CI; container user is `node`; no secrets in layers (scan); digest recorded per release; rollback reinstates a previous digest and health verifies |
| Tests | image smoke job; negative test that the image refuses to start when `PUBLIC_ORIGIN` is missing (fail-closed proof in-container) |
| Deps none · Blocks G-T09, M4 RC · ED 1.5–2.5 · Cx 3 · Risk low-med |
| Agent OpenCode · Par yes · Milestone **M1** · **Gate B3** |

### `G-T09` — HEL1 public host verification and cutover · **P1**
| | |
|---|---|
| Problem | `grants.salesos.se` DNS/TLS/reverse-proxy behaviour is entirely unverified; HEL1 reportedly runs an older revision (`036376e3…`) than `main` (`5fa6d1f`). |
| Evidence | `docs/deployment/public-host-grants-salesos-se.v1.md` (plan, not evidence); issue #3 (revision + health observation) |
| Expected | Execute the runbook: DNS, certificate + renewal, proxy header hygiene (`X-Forwarded-Proto/Host` correct), HSTS on https, CSP `connect-src` names the public origin, backend unreachable from the internet, deploy the pinned digest, smoke matrix |
| Acceptance | Every smoke check recorded with output; `docker exec` from outside the host cannot reach `:3111`; certificate expiry > 60 days with auto-renew verified |
| Deps G-T08 · ED 1.0–2.0 · Cx 3 · Risk **high** (production) |
| Agent Human executes, agent verifies · Par no (needs G-T08) · Milestone **M1/M5** · **Gate B5** |

---

## D. P2/P3 — Product and quality

### `G-T11` — Complete PR #12 official-sources importer · **P2**
Problem: importer normalises 17 Vinnova candidate rounds but source URLs and eligibility rules are unverified, so it could produce **wrong eligibility advice**. Evidence: PR #12 body ("no independently verified eligibility/source URLs"), 6 new files. Expected: verify every source URL + eligibility claim against the authority's page with a dated `checkedOn`; add a boundary test proving the tool is read-only w.r.t. `data/grants/*.json`; decide staging persistence. Acceptance: every imported row cites a live, human-verified URL and date; tool cannot write the catalog. Tests: boundary test, schema validation of staged output. Deps: human fact verification. ED 2–4 · Cx 3 · Risk med · Agent Human+Arena · Par yes (**off the GO path**) · Milestone M2.

### `G-T12` — Release process: changelog, semver tag, digest recording · **P2**
Problem: no tags, no changelog, no artifact identity → no reproducible release, no rollback anchor. Evidence: `git tag -l` empty; `deployment-architecture.md` §6. Expected: `CHANGELOG.md`, `v<version>` tags, digest + CI run id recorded in `docs/STATUS.md` per release. Acceptance: `1.0.0` only after all release gates; every deploy traceable to digest. ED 0.3–0.5 · Cx 1 · Risk low · Agent OpenCode · Par yes · M2.

### `G-T14` — Nordic catalog second batch · **P2**
Problem: HD-012 shortlist partially encoded; second batch needs a fresh sourced sheet (existing rule). Evidence: `BLOCKERS.md` BL-015 closure note; `docs/design/d11-sources-second-batch.md`. Expected: new rows with primary sources, `checkedOn`, human facts review. Acceptance: schema validation + freshness report + human sign-off. ED 2–3 · Cx 2 · Risk med (factual accuracy) · Agent Human+Arena · Par yes · M2.

### `G-T15` — Scheduled freshness automation · **P3**
Problem: freshness is available (`/v1/freshness`, CLI) but nothing runs it on a schedule. Expected: scheduled report + alert on stale/closed rows. ED 1 · Cx 2 · Agent OpenCode · Par yes · M6.

### `G-T16` — SalesOS proxy end-to-end verification · **P2**
Problem: the optional SalesOS module path is asserted by HD-014 but the consumer lives in a 403 repository. Expected: E2E test that the SalesOS-owned proxy matches `GET /v1/contract` digest and that match/draft results equal `POST /v1/match`. Deps: `salesos` access (**BLOCKED X-01**). ED 1.5–2.5 · Cx 3 · Agent Codex · Par yes · M3.

### `G-T17` — Consolidate duplicate audit/design docs · **P3**
Problem: `docs/audit/`, `docs/archive/completed/audits/`, `docs/ai-development/audits/` and `docs/archive/completed/design/` contain near-identical copies (e.g. the 2026-09-09 development-source audit exists twice, 17 files each). Evidence: `find docs` listing. Expected: one canonical location, the rest removed with a pointer. ED 0.5 · Cx 1 · Risk low · Agent Arena · Par yes · M6.

---

## E. Blocked — cannot be executed in this session

| ID | Item | Blocker | Effect on confidence |
|---|---|---|---|
| `X-01` | Audit `salesos` (Core) incl. **PR #72** (IMAP failover, stale-writer isolation, DB authority, rollback), **#126** (PostgreSQL/IMAP security), **#87** (UI/CI), **#94** (frontend/SSO), **#97** (conflicts), **#103** (local CI) | HTTP 403 | **The master prompt's PR #72 rule is UNSATISFIED and stays NO-GO.** No production-safety inference is possible. |
| `X-02` | SSO / per-user identity / tenancy decision for Grants | supersedes HD-014; human decision | Blocks any multi-customer marketing claim |
| `X-03` | Runner isolation evidence | 403 | B4 partially open |
| `X-04` | Branch protection read/write | 403 | B4 open |
| `X-05` | MATTEX / ZBOOK / HEL1 node access | no network route | Infrastructure plan provisional; cleanup unexecutable |
| `X-06` | HEL1 abandoned containers/volumes/vhosts discovery | no route | Cannot be assessed, deliberately not guessed |
| `X-07` | 12 of 13 sibling repositories (`nova-prospecting`, `marketing-ai`, `salesos-media-studio`, `salesos-rights`, `PropertyX`, `LegalOS`, `agent-infra`, `agent-console`, `mattex-dev-broker`, `synkrisis-core`, `synkrisis-web`) + `MATTEX-SUITE`, `nova-release-v1.5` (404) | 403 / not found | **Ecosystem readiness NOT ASSESSED beyond `salesos-grants`** |

---

## F. Summary counts

| Priority | Tasks | Effort |
|---|---|---|
| P0 | 4 (`G-T04`–`G-T07`, `G-T10`) | 5.0–7.0 ED |
| P1 | 5 (`G-T01`, `G-T02`, `G-T03`, `G-T08`, `G-T09`) | 3.2–5.2 ED |
| P2 | 6 (`G-T11`–`G-T16`, `G-T13`) | 6.3–11.5 ED |
| P3 | 2 (`G-T15`, `G-T17`) | 1.5 ED |
| Blocked | 7 (`X-01`–`X-07`) | cannot estimate |

**Not-required-for-GO but recommended:** `G-T11`, `G-T14`, `G-T16`, `G-T17`.
**Required for GO:** `G-T03`–`G-T10` (+ `G-T12` for a traceable RC).
