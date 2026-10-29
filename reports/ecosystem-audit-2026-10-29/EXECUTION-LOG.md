# EXECUTION LOG — what was implemented after the audit

**Date:** 2026-10-29 · **Branch:** `arena/445c46b3-salesos-grants` · **Base:** `main` @ `5fa6d1f`
**Rule applied:** codeable and verifiable work is executed now; anything needing production credentials, host access or a privileged admin identity is prepared to the last safe step and recorded as a blocker rather than faked.

---

## 1. Delivered and verified in this session

| Audit task | Deliverable | Evidence |
|---|---|---|
| `G-T04` | `scripts/ops/remote-enumeration.cjs` — NUL-delimited enumeration, strict per-name validation, concatenation/traversal/control-char/duplicate rejection | `test/ops-remote-enumeration.test.mjs`, **19 tests**; the incident signature is a failing-then-passing test |
| `G-T05` | `scripts/ops/backup-run.cjs` — creates **and verifies** the encrypted snapshot, manifest (counts, bytes, SHA-256, createdAt), placeholder-key refusal, no overwrite, empty-runtime opt-in | `test/ops-backup-run.test.mjs`, **18 tests** |
| `G-T07` | Alert events on every failure path (stderr always + operator sink), plus `backup_record_count_collapsed` detection | tests T-BKP-3, T-BKP-12 |
| `G-T07` | `scripts/ops/freshness-check.cjs` — stale / missing / corrupt / future-dated detection | `test/ops-freshness.test.mjs`, **8 tests** |
| `G-T06` | `scripts/ops/restore-drill.cjs` — populated synthetic restore with 6 negative controls; run here → `RESTORE_DRILL_PASS`, **15/15 checks**, 8 records across 4 collections | `test/ops-restore-drill.test.mjs`, **6 tests** |
| `G-T08` | `.github/workflows/image.yml` (build, non-root, image hygiene, probe/auth smoke, in-container fail-closed assertion, compose topology) + `compose.production.yml` readiness healthcheck and `no-new-privileges` | workflow added; **executed and diagnosed** (run `40859652175`) |
| — | `docs/RUNTIME-BACKUP-OPERATIONS.md` operator runbook (systemd units, alert sink, verification, restore, drill) | cross-linked from `docs/RUNTIME-RECOVERY.md` |
| `G-T01` / `G-T02` | `BLOCKERS.md` corrected: BL-014 runner half **closed with run ids**, BL-003 narrowed to admin-only, **BL-019** and **BL-020** added | `BLOCKERS.md` header + rows |
| — | `TASKS.md` and `docs/STATUS.md` updated with dated, evidence-bearing entries | both files |

### Test and quality numbers (all executed here)

| Check | Before | After |
|---|---|---|
| `npm test` | 348 pass | **393 pass / 0 fail / 0 skipped** |
| Coverage | 95.27 / 85.35 / 93.73 | 94.72 / 83.58 / 94.23 (gates 90 / 80 / 90 — PASS) |
| `npm run lint` | PASS | PASS (credential scan clean) |
| `npm run typecheck` · `npm audit` · `openapi:check` | PASS | PASS · 0 vulnerabilities · 30 paths in sync |

The coverage dip is expected and acceptable: ~700 new lines of ops code are now measured, and the thresholds still hold with margin.

### CI validation of the workflow changes (real runner, not inspection)

| Commit | Run | Result |
|---|---|---|
| `4f20c52` | `40860183327` (PR), `40860174249` (push) | 6/6 SUCCESS |
| `41574f7` | `40860864956` | 6/6 SUCCESS |
| `b880cfb` | `40861629191` | 6/6 SUCCESS |

Job detail for the Node 22 / UTC leg of `40861629191` (runner `grants-zbook-isolated-02`):
steps 1–13 all `success`, including the two new ones —
**11 "Restore drill evidence (Node 22, UTC only)"** and **13 "Package boundary (npm pack)"**.
So `RESTORE_DRILL_PASS` and the packaging assertion are now produced by CI on every PR,
rather than asserted in a document.

The narrowed `on.push` (main + `v*` tags only) is confirmed working: this branch's later
commits were validated by `pull_request` events, exactly as intended, and no branch push
executed code on the runner.

---

## 2. Verified facts discovered while executing (these change the plan)

### F1 — The runner cannot talk to the docker daemon (new blocker `BL-019`)

`image.yml` run **`40859652175`** (2026-10-29, runner `grants-zbook-isolated-02`) failed in preflight with:

> *"docker CLI present but the daemon is unreachable for this runner user."*

So the container image is **inspection-verified only**, and no digest can be recorded. This is a host permission on ZBOOK, not a code defect. The workflow is therefore deliberately **dispatch/tag-triggered only** until that is fixed — automatic PR triggering would turn a host problem into a red check on every container-touching PR, and a skipped build must never be presented as a green image. The exact unblock steps are in `BL-019`.

### F2 — The CI runner half of `BL-014` is genuinely satisfied

Six-job runs execute and pass on `grants-zbook-isolated-02` (run `40798658162`, jobs spanning 01:10:57Z–01:22:20Z, plus my own run on this branch). `BLOCKERS.md`, `TASKS.md` and `docs/STATUS.md` all still claimed "no hosted run has verified availability" — corrected with run ids.

### F3 — A merge gate still does not exist

`/branches/main/protection` remains **403**. The independent proof stands: PR #11 merged 91 s after its CI failed. Nothing in this session could change that; it needs a GitHub admin (`BL-003`).

---

## 2b. Branch retirement executed (`G-T13`)

16 remote refs → **3** (`main`, the open PR #12 branch, this session's branch). All 15
retired branches are archive-tagged (`archive/*-20261029`), pushed and verified present
**before** deletion, so nothing is unreachable. Each was re-checked for unique content
against the current `main` immediately before retiring it — 14 held zero unique files.

The one branch that did hold unique content, `arena/01a0f67b-salesos-grants`, was
harvested byte-identically (SHA-256 verified) into `harvested/` with a provenance header
that maps each of its sections to its current authority, and retired only afterwards.

This closes the documented cause of the historical BL-017 near-miss: 15 stale branches
that all looked plausible to an agent choosing where to work.

## 3. Deliberately NOT done (and why)

| Not done | Reason | Where recorded |
|---|---|---|
| Installing the backup/freshness timers on the host | No route to HEL1/MATTEX; changing a production timer needs approval | `BL-020`, runbook §4–§6 |
| Wiring a real alert sink | Requires knowing the operator's channel + credentials | `BL-020`, runbook §5 |
| Key escrow | Two-custodian, offline, human process by definition | `BL-020`; audit `G-T10` |
| Drilling against the real runtime volume | Would need host access and a write barrier; the local drill with synthetic data is the safe equivalent | `BL-020` |
| Building/publishing the image | Daemon unreachable (`F1`) | `BL-019` |
| Enabling `runtimeWrites` | Hard gate: `BL-020` must close with host evidence first | `BLOCKERS.md`, `docs/STATUS.md` |
| Merging PR #12 | Author-owned; eligibility facts unverified; off the critical path | `pull-request-audit.md` §2 |
| Deleting the 14 stale branches | Irreversible; needs human approval | `branch-and-merge-plan.md` §4 |
| Auditing the 13 other repositories | HTTP 403 | `AUDIT-SCOPE-LIMITATIONS.md` |

---

## 4. Effect on the audit verdicts

| Verdict | After this work |
|---|---|
| `salesos-grants` → production with customer data | **Still NO-GO.** B1 (populated restore) is now *proven in principle* by the drill but not *in the real environment*; B2/B3/B6 (operated alerting, image, escrow) remain open. |
| `salesos-grants` → restricted pilot (synthetic/empty runtime) | **CONDITIONAL GO, strengthened.** The recovery path is no longer only a primitive — there is a runner, a manifest, a freshness check, alerts and a repeatable drill. |
| Ecosystem | Unchanged: **NOT ASSESSED** (403). |

The critical path shortened in the only place it could without host access: the **code** for `G-T04`/`G-T05`/`G-T06`/`G-T07` is done and tested, so what remains on `G-T04`→`G-T10` is installation, one real drill and the escrow ceremony — which is host time, not development time.

## 3c. The parity claim became executable (2026-10-29)

`scripts/ci-local.sh` carried a header sentence saying the script and `ci.yml`
"cannot drift silently". They did: the restore-drill and package-boundary steps
were added to CI and not to the script, so a local `PASS` no longer meant what
the script asserted. The header is now backed by `test/ci-parity.test.mjs`.

The test deliberately asserts *semantics*, not formatting — it compares the set
of CI step commands against the local ones, checks that coverage and the drill
are gated on the same Node/timezone condition in both files, that the push
trigger stayed narrowed to `main` + `v*` tags (accepting either the inline and
block YAML form), and that no step tolerates failure via `|| true` or
`continue-on-error`. An earlier draft asserted the trigger's literal text and
failed on a legitimate block-form `push:` — a test that fails on correct input
is worse than no test, so the assertion was moved to the property.

**Negative control, executed:** removing the package-boundary step from
`ci-local.sh` produces

```
package boundary missing from ci-local.sh (scripts/check-package-boundary.mjs)   # pass 4, # fail 1
```

and restoring the file returns **5/5 pass**. The guard has been observed failing
for the exact reason it exists, which is the only evidence that it is not
vacuous.

Final state for this branch: `npm test` **417 / 0**, `npm run lint` clean
(298 tracked files, no credentials), coverage unchanged at
`all files 94.88 / 83.68 / 94.29`, `scripts/ci-local.sh` **6/6 PASS with 417
tests and identical TAP** across Node 20/22 × UTC/Stockholm/Auckland, and
GitHub Actions run `40918754551` on head `ae63a48` **6/6 success**.
