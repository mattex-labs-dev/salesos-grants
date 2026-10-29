# Merge gate — the local substitute for branch protection

**Status:** implemented and verified 2026-10-29. **Scope:** this repository, developer
machines and agents working in a clone. **Not a GitHub control.**

## Why this exists

`BL-003` has been open since the 2026-09-06 audit for a reason that is not a defect:
this repository's plan does not include branch protection or repository rulesets, and
`GET /repos/{owner}/{repo}/branches/main/protection` returns **403** to every identity
available here. The consequence is recorded in the blocker itself — **PR #11 was merged
91 seconds after its CI run failed**, and `main` stayed red until a manual re-dispatch.

The Human's direction on 2026-10-29 was explicit: *"We can't use branch protection
because we don't have a subscription — resolve this locally."* So the gap is closed by
**verification at the point of merge** rather than by configuration on the server.

## What it does

Two tools, both tested, both honest about their limits.

### 1. `scripts/ops/merge-gate.mjs` — merge by evidence

```bash
npm run gate -- --pr 14           # verdict for a pull request
npm run gate -- --sha <commit>    # verdict for any commit
npm run gate -- --pr 14 --merge   # gate, then merge only if it passes
```

The gate reads the matrix **from `.github/workflows/ci.yml`** and derives the exact
check-run names GitHub will report (`build-test (20, UTC)` … `build-test (22,
Pacific/Auckland)`). It then requires every one of them to be `completed` with
`conclusion: success` **on the pull request's current head commit**.

| Verdict | Exit | Meaning |
|---|---|---|
| `MERGE_GATE_PASS` | 0 | All expected checks green on this exact commit. |
| `MERGE_GATE_FAIL` | 1 | A check is red, skipped, still running, missing, duplicated, or an unexpected job failed. |
| `MERGE_GATE_BLOCKED` | 2 | Could not verify: no check runs, stale commit, closed/merged PR, `gh`/auth failure, unparseable workflow. |

The asymmetry is deliberate and follows the repository's standing rule: **a red check
is evidence of a problem; an unreadable check is absence of evidence.** Absence of
evidence is `BLOCKED`, never `PASS`.

Rules the gate enforces that a naive `gh pr checks` does not:

- **Stale evidence is rejected.** Green checks attached to an older push do not
  authorise merging a newer commit — the "I re-ran it locally, looks fine" bypass.
- **Missing and duplicated rows fail closed.** If one context appears twice, the gate
  says so instead of picking one.
- **Skipped ≠ green.**
- **Unexpected failures count.** A red job that is not in the matrix (e.g. the image
  workflow) still blocks the merge.
- **The matrix is read, not hard-coded.** Adding Node 24 to `ci.yml` widens the gate
  from 6 to 9 checks with no code change. An `include:`/`exclude:` matrix is *refused*
  rather than guessed, because a partly understood matrix produces expected names that
  do not exist.

### 2. `scripts/ops/push-guard.mjs` + `scripts/githooks/pre-push` — main is merge-only

```bash
npm run hooks:install    # git config core.hooksPath scripts/githooks
```

Refuses `git push` that targets `refs/heads/main` (or `master`), including the
renamed-ref form (`arena/x -> main`) and deletion of `main`. Tags are untouched, so the
`archive/*-20261029` branch-retirement tags still push normally.

## What it does **not** do

Stated plainly, because a local gate that is believed to be a hard control is more
dangerous than no gate at all:

1. **It cannot stop the GitHub web UI.** Anyone with write access can click *Merge* on a
   red PR. Only server-side branch protection prevents that, and it is unavailable here.
2. **`--no-verify` bypasses the hook.** It catches the reflex, not an adversary.
3. **Hooks are per-clone.** A fresh clone or a new agent workspace has no hook until
   `npm run hooks:install` runs. Nothing here can force that.
4. **It does not protect `main` from a force-push by someone who ignores all of this.**

The practical mitigation for (1)–(4) is procedural and is recorded here so it is not
forgotten: **merges go through `npm run gate -- --pr N --merge`, and the gate output is
pasted into the PR or the session log.** When a subscription with branch protection
becomes available, configure the six contexts as required and keep the gate as a
second pair of eyes.

## Evidence

| Claim | Evidence |
|---|---|
| Derives the 6 real contexts from `ci.yml` | `T-MG-1`, `T-MG-2` (9 after widening the matrix), `T-MG-3` (refuses `include:`) |
| Refuses the PR #11 accident | `T-MG-5` replays it: red `build-test (22, UTC)` → `FAIL` naming that job |
| Refuses in-progress / skipped / missing / duplicated | `T-MG-6`, `T-MG-7`, `T-MG-8`, `T-MG-9` |
| Refuses stale evidence | `T-MG-12` |
| Never converts no-evidence into a pass | `T-MG-11` |
| Works against the real API | Live runs 2026-10-29: merged PR #14 → `BLOCKED`; `main` mid-run → `FAIL` naming the two unfinished jobs; `3820837` → `PASS` with 6/6 |
| Refuses direct pushes to `main` | `T-PG-1` … `T-PG-8`; hook executed against `refs/heads/main` → `PUSH_GUARD_REFUSED`, exit 1 |
| Exit codes are asserted, not assumed | `T-CLI-1` … `T-CLI-6` spawn both scripts and check the process exit status — a correct verdict printed with the wrong exit code would still be a broken gate. `T-CLI-6` pins the rule that `BLOCKED` never exits 0. |
| Network paths | The `gh`-backed branches are covered by the live runs above rather than by unit tests: a test that needs GitHub auth would fail on any runner without it, and a skipped test is not evidence. |

## Tests

`test/merge-gate.test.mjs` (13), `test/push-guard.test.mjs` (8), `test/gate-cli.test.mjs` (6) —
27 tests. Coverage for the CLI portions is reported by `npm run coverage`; `merge-gate.mjs`
sits at ~80% with the remainder being the `gh` calls described above.

## Related

- `BLOCKERS.md` `BL-003` — status changed from *OPEN, admin only* to *mitigated locally,
  still open on the server side*.
- `docs/RELEASE-PROCESS.md` — the release gate this sits in front of.
