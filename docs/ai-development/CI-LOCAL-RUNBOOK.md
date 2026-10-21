# CI-LOCAL-RUNBOOK — running the CI matrix without GitHub Actions

_Status: active local matrix evidence; canonical blocker: BL-014 in `BLOCKERS.md`._
_Last local matrix verified: 2026-10-11; six jobs green (Node 20/22 × UTC/Europe-Stockholm/Pacific-Auckland), including the Node 22/UTC coverage step. Current workflow targets the Human-approved isolated `self-hosted, linux, x64` pool; the first hosted run is pending._

## 1. Why this exists

GitHub-hosted Actions in this repository failed at **job-launch level**: every `build-test`
job died with `steps: []` because the account billing/spending limit blocked hosted runners
(see **BL-014**, plus **BL-003** for required checks). On 2026-10-11 the Human approved an
isolated/ephemeral self-hosted pool with labels `self-hosted, linux, x64`; `.github/workflows/ci.yml`
now uses those labels, but the first hosted run has not yet proven that pool is available. The
failure is not a code-test failure — the same commands pass locally.

Until the approved self-hosted runner completes a full workflow, the merge gate in `AGENTS.md`
§5 ("build passes, tests pass under `TZ=UTC` and `TZ=Pacific/Auckland`") must still be provable
locally. `scripts/ci-local.sh` executes the workflow's matrix commands for **every** Node/TZ
combination and records machine-readable evidence that any agent or human can re-run and diff.

## 2. How any agent runs it

```bash
npm run ci:local              # full ci.yml matrix: node {20,22} x tz {UTC, Europe/Stockholm, Pacific/Auckland}
scripts/ci-local.sh           # identical; direct invocation
```

Useful variants:

```bash
scripts/ci-local.sh --node 22 --tz UTC                    # fast single job while iterating
scripts/ci-local.sh --extended-tz                          # adds Etc/GMT-14 and Etc/GMT+12 (audit practice)
scripts/ci-local.sh --no-install                           # reuse an existing node_modules/
scripts/ci-local.sh --cleanup                              # remove node_modules/ + lib/ afterwards
scripts/ci-local.sh --allow-skip                           # tolerate a Node major that cannot be resolved (offline)
scripts/ci-local.sh --strict-skip                          # treat any skipped job as failure (default on CI-style runs)
scripts/ci-local.sh --log-dir /tmp/ci --keep-logs 20       # different evidence location / retention
```

`--help` prints the full option list.

## 3. What it proves — and what it does not

**Proves**

- The exact workflow commands pass for every matrix Node major and process timezone.
- The suite result set is **identical across timezones** (the R-10 / T-002 invariant). The
  script hashes the sorted TAP result lines per job and fails on any mismatch.
- Exactly **one** legacy smoke marker per job (`T-034` invariant).
- The npm package boundary is still tight: the pack check fails the job if `web/`, `docs/`,
  `test/`, `src/` or `data/companies/` appears in `npm pack --dry-run`.

**Does not prove**

- Real GitHub runner provisioning, Actions health, branch-protection state, or required-check
  configuration. BL-014/BL-003 still require a GitHub-admin-capable Human/agent.
- That the workflow YAML is valid for GitHub's own parser. The matrix is *read from* `ci.yml`,
  so a workflow edit changes what runs here, but YAML/Actions-schema validity is not checked.

Local runs therefore **complement**, never replace, the required check on `main`.

## 4. Environment requirements

| Requirement | Notes |
|---|---|
| `bash` ≥ 4 (uses `mapfile`) | Linux/macOS/WSL/Git-Bash. Hosted workflow now targets a Linux x64 self-hosted runner; its first hosted run will verify availability. |
| `node` for the current major | Used directly; no download needed. |
| `npm` (the one shipping with `node`) | Runs `npm ci`, `npm run build`, `npm test`. |
| network or npx cache | Only when a Node major differs from the current one — the script resolves it with `npx -y node@<major>`. |
| `npx` offline fallback | If a major cannot be resolved, that job is marked `SKIPPED`; use `--allow-skip` to keep the run green and record the gap honestly, or `--strict-skip` (default) to fail. |

The script is **fail-loud about skips** by design: a skipped Node major is visible in the table
and in `summary.json`, so an agent can never report "CI green" while silently not testing a
required major.

## 5. Evidence contract

Each run writes to a git-ignored directory (default `.ci-local/<UTC timestamp>/`):

| File | Content |
|---|---|
| `SUMMARY.md` | human/agent-readable result table, parity verdict, totals, and the "does not prove" caveat |
| `summary.json` | machine-readable: matrix, per-run totals, `timezone_parity`, `timezone_parity_failed`, `log_dir` |
| `node<major>-<tz>.log` | full step-by-step log for that job, including the raw `node --test` TAP output |
| `node<major>-<tz>.tap` (in `.tmp`, pruned) | sorted TAP result lines used for parity hashing |

Exit codes: `0` all executed jobs passed · `1` at least one job (or the parity check) failed ·
`2` usage/configuration error · `3` a job was skipped under `--strict-skip`.

To attach evidence to a task, `TASKS.md` entry or PR, quote `SUMMARY.md` plus the `summary.json`
`run_id`. Use `--keep-logs N` to bound disk use (default keeps the newest 5 runs; `0` keeps all).

## 6. Verified baseline (2026-09-10)

```text
NODE       TZ                     INSTALL  BUILD    PASS    FAIL   SMOKE  RESULT
node20     UTC                    OK       OK       141     0      1      PASS
node20     Europe/Stockholm       OK       OK       141     0      1      PASS
node20     Pacific/Auckland       OK       OK       141     0      1      PASS
node22     UTC                    OK       OK       141     0      1      PASS
node22     Europe/Stockholm       OK       OK       141     0      1      PASS
node22     Pacific/Auckland       OK       OK       141     0      1      PASS

timezone parity: PASS (identical TAP results in all 6 jobs)
totals: 6 passed, 0 failed, 0 skipped (of 6)
```

Host used: Node `v22.22.3`, npm `10.9.8`; Node 20 resolved as `v20.20.2` via `npx node@20`.

### Self-check / falsification (why the signal can be trusted)

A runner that always passes is worthless, so the script is falsified deliberately:

1. **Negative probe** — a temporary test asserting `process.env.TZ === 'Pacific/Auckland'` was
   added, then the 2-zone run (`UTC`, `Pacific/Auckland`) executed: UTC reported
   `141 pass / 1 fail` and `RESULT FAIL`, Auckland passed, and parity reported
   `FAIL (2 different TAP result sets)`. Script exit code `1`. The probe was then removed.
2. **Positive run** — the same single job without the probe: `RESULT PASS`, exit code `0`.
3. **Pack-leak check** — the forbidden-path check in §3 runs on every passing job; a leak fails
   the job rather than being reported as a warning.

## 7. Relationship to repository governance

- `AGENTS.md` §5 definition-of-done asks for `npm run build` + tests under `TZ=UTC` and
  `TZ=Pacific/Auckland`. `npm run ci:local` is a strict superset of that requirement
  (it also covers Node 20/22 and Europe/Stockholm).
- A green local run is **evidence**, not a merge authorisation: the Human merge gate and
  `BL-014`/`BL-003` remain unchanged. Do not report a local run as "the required check passed".
- The script adds no runtime dependency, no secret handling and no network access beyond
  `npm ci` and `npx node@<major>`.
