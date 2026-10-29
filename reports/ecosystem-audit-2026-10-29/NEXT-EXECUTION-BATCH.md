# NEXT EXECUTION BATCH

Ready-to-start work, in dependency order. Each step is safe to begin today unless marked.

**Do not start** anything that touches `feat/official-grants-sources` (PR #12 author owns it) or `main` (human merges only).

---

## Batch 1 — start immediately, fully parallel, no privileged access needed

### 1. `G-T04` — Repair off-host backup enumeration · **P0** · agent: **Codex**
- Branch: `fix/backup-enumeration-repair`
- Root cause: SSH/`find -printf` argument handling concatenated two filenames into one path.
- Write the enumeration in source control with **null-delimited** output or a fixed allowlist. Reject malformed/concatenated entries. Fail closed when the remote SHA cannot be fetched.
- **First commit must be a failing test** reproducing the concatenation: `...20261021...tar.gzgrants-runtime-20261022...tar.gz`.
- DoD: unit tests (concatenated names, empty output, missing file, SHA mismatch, paths with spaces/newlines), `bash scripts/ci-local.sh --strict-skip` green, Arena review.

### 2. `G-T08` — Container build + image smoke in CI · **P1** · agent: **OpenCode**
- Branch: `ci/docker-build-smoke`
- Add a job to `ci.yml`: build image → run as non-root → `/health/live` 200, `/health/ready` 200, `/v1/grants` 401 then 200 with key → `docker compose -f compose.production.yml config`.
- Include a **negative** smoke: image must refuse to start when `SALESOS_GRANTS_PUBLIC_ORIGIN` is missing (proves fail-closed in-container).
- Record the image digest as a job artifact; document rollback-by-digest.
- DoD: green in CI on `grants-zbook-isolated-02`; digest captured.

### 3. `G-T01` + `G-T02` — Register truth · **P1** · agent: **Arena**
- Correct `BLOCKERS.md` BL-014 (runner half satisfied: cite runs from 2026-10-28/29 and runner `grants-zbook-isolated-02`), `TASKS.md` header, `docs/STATUS.md`, and the `scripts/ci-local.sh` header comment.
- Narrow issue #8 to the isolation-verification remainder; keep #6 open.
- DoD: no document states a fact contradicted by `EVIDENCE-INDEX.md` §E.

### 4. `G-T03` (part 2 only) — Narrow the workflow trigger · **P1** · agent: **OpenCode**
- Change `on: push:` to `on: push: branches: [main] tags: ['v*']`.
- Rationale: today any branch push executes arbitrary code on the self-hosted runner.
- **Do not** attempt the required-checks part — that needs a privileged identity (`G-T03` part 1).

---

## Batch 2 — after Batch 1 items 1–2 land

### 5. `G-T05` — Encrypted snapshot format in the scheduled path · **P0** · agent: OpenCode
Depends on `G-T04`. Scheduler must call `runtime-snapshot.cjs` create+verify. Empty/dir-only archives rejected unless `--allow-empty` is explicit.

### 6. `G-T03` part 1 — Runner isolation + required checks · **P1** · owner: **human/admin**
Needs the identity behind `X-03`/`X-04`. Verify: dedicated OS/VM identity, no shared SSH keys or API secrets, no host Docker socket, pinned runner version, FS least privilege, cleanup between runs, resource limits, no route to HEL1. Then make the six `build-test (node, tz)` contexts **required**, require up-to-date branches, block force-push.
- **Negative test required:** attempt to merge a PR with a red check and confirm it is blocked.

### 7. `G-T07` — Backup alerting · **P0** · agent: OpenCode + human for the sink
Depends on `G-T05`. Alert on: run failure, missing run, archive below size threshold, record-count deviation.
- **Negative test required:** induce a failure and capture the alert.

---

## Batch 3 — the critical-path proof

### 8. `G-T06` — Populated synthetic restore drill · **P0** · agent: **Codex**
Depends on `G-T05`. Build populated synthetic runtime → snapshot → verify → restore into a **new** directory → assert identical counts for companies/applications/webhooks/dispatchLog. Negative controls: corrupted snapshot rejected, wrong key rejected, dropped record detected.
- DoD: signed drill log, repeatable by a second operator using only the runbook.

### 9. `G-T10` — Key escrow · **P0** · human-led, Codex assists
Depends on `G-T06`. Two-custodian offline escrow, rotation runbook, and a restore performed **using only escrowed material** on a machine that never saw the original key.

---

## Batch 4 — deployment (needs HEL1 access, `X-05`)

### 10. `G-T09` — HEL1 public host verification and cutover
Depends on `G-T08`. Execute `docs/deployment/public-host-grants-salesos-se.v1.md`. Verify: DNS, cert + auto-renewal, `X-Forwarded-Proto/Host` handling, HSTS on https, CSP `connect-src` = public origin, **backend unreachable from the internet**, smoke matrix recorded. Deploy the pinned digest (`runtimeWrites=0`, `liveDispatch=0`, `hostAdapter=0`).

---

## Batch 5 — release

### 11. `G-T12` — Changelog, tag, digest record → **M4 release candidate**
Two clean builds must yield the same digest. Tag `v0.4.0` (not `1.0.0` until all gates). Rollback rehearsed: redeploy previous digest, verify health, redeploy candidate.

### 12. **M5 rollout**
Deploy → smoke → 24 h observation (backup alert verified live) → scoped human approval → `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=1` → **immediately take a real snapshot and restore it to a scratch directory** as the first real recovery proof.

---

## Parked deliberately (do not start)

| Item | Why |
|---|---|
| PR #12 importer merge | Author's gates unmet; wrong eligibility advice = product-integrity failure. Author-owned branch. |
| Branch retirement (`G-T13`) | Needs human approval; low risk but irreversible. Do after Batch 1 to keep the tree stable during recovery work. |
| HEL1 cleanup (`hel1-cleanup-plan.md`) | Must follow, not precede, recovery repair. Requires human + route. |
| Enabling `runtimeWrites` | **Hard-blocked** until `G-T06` + `G-T07` + `G-T10` are green with evidence. |
| Ecosystem audit of 12 sibling repos | Blocked on access (`X-07`), not on effort. |
| SalesOS PR #72 / #126 / #87 / #94 / #97 / #103 | Blocked (`X-01`); remains **NO-GO** by default. |

---

## First 20 actions (exact order)

1. Confirm who holds admin rights for `mattex-labs-dev/salesos-grants` (needed for `G-T03`).
2. Request an installation token with read access to the other 14 repositories (`X-07`).
3. Request HEL1 access for one agent/human pair (`X-05`).
4. Open `fix/backup-enumeration-repair`; commit the **failing test** for the concatenated filename case.
5. Complete `G-T04` enumeration helper + tests; open PR.
6. Open `ci/docker-build-smoke`; add build + positive smoke.
7. Add the negative fail-closed image smoke.
8. Open `chore/ci-trigger-narrowing`; restrict `on: push` to `main` + tags.
9. Open `chore/register-refresh`; correct BL-014/TASKS/STATUS/ci-local header with run ids.
10. Narrow issue #8; add run-id evidence; keep #6 open.
11. Review + merge PRs from steps 5–9 (Arena review, then human merge; CI must be green — verify by attempting a red merge per step 15).
12. Open `feat/backup-encrypted-format`; wire scheduler to `runtime-snapshot.cjs`.
13. Implement empty-archive rejection with a test that fails when `--allow-empty` is absent.
14. Open `feat/backup-alerting`; define the alert contract with the human who owns the sink.
15. **Admin:** verify runner isolation; make six `build-test` required; negative-test a red merge.
16. Open `test/populated-restore-drill`; implement the drill + runbook.
17. Run the drill; capture the log; Arena + human review the artifact.
18. Write `docs/key-escrow-runbook`; recruit the second custodian.
19. Perform restore-from-escrow on a clean machine; record it.
20. Execute `G-T09` on HEL1 (pinned digest, writes OFF) → begin M4 RC.

Steps 1–3 are **human-dependent and gate the timeline**, not engineering. Start them first even though they produce no code.
