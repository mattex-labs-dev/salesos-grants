# Multi-agent workflow — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-11

How work moves from idea to `main` with five roles (Arena, OpenClaw, OpenCode, Codex, Human).
Roles and hard rules are defined in `AGENTS.md`; this file is the *procedure*.

```
Arena audit ──► TASKS.md (BLOCKED/READY) ──► OpenClaw picks & routes ──► OpenCode / Codex
      ▲                                                                       │
      │                          Arena review (if review: arena)  ◄───────────┤ PR
      │                                                                       ▼
      └──────────────── docs/STATUS.md ◄── OpenClaw roll-up ◄──────── Human merges to main
```

## 1. Cadence

| When | Who | Does |
|---|---|---|
| Start of any session | every agent | read `AGENTS.md`, `TASKS.md`, `BLOCKERS.md`, `HUMAN-DECISIONS.md`, `docs/STATUS.md` (latest entry). Run `git status`, `git log -1`, confirm branch. |
| Before routing | OpenClaw | verify each candidate task: all `depends_on` are `DONE`; no `blocked_by` open; no other `IN_PROGRESS` task lists overlapping files. |
| Before coding | owner | copy the task's acceptance criteria into `.cursor/EXECUTION_STATUS.md`; run the pre-flight (§5) on the *baseline* so you know what was already red. |
| Before `REVIEW` | owner | pre-flight green; every AC ticked with evidence in `TASKS.md`; PR opened from the task branch. |
| After each major change | Arena | independent review (for `review: arena` tasks): re-run the audit probes that the task claims to fix; verdict in the PR. |
| Session end | OpenClaw | update `docs/STATUS.md`; move finished tasks; add any new `BL-`/`HD-` entries surfaced. |
| Periodically / on request | Arena | full read-only audit → new dated file under `docs/ai-development/audits/` (promote finished audits to `docs/archive/completed/audits/`); refresh `TASKS.md`. |

## 2. Task lifecycle

```
BLOCKED ──(deps DONE, blockers closed; OpenClaw)──► READY
READY ──(OpenClaw assigns owner + branch)──► IN_PROGRESS
IN_PROGRESS ──(owner: AC ticked, PR open)──► REVIEW
REVIEW ──(Arena verdict if required; Human merge)──► DONE
any ──(Arena decision, reason logged)──► DROPPED
```

- **One owner.** The `Owner` column is the lock. If you are not the owner, you do not edit the task's files.
- **Branch naming.** `task/T-NNN-short-name` for implementation; `arena/<session-id>-salesos-grants` for Arena sessions. Never commit to `main`.
- **Escalation.** OpenCode fails the same task twice (pre-flight still red, or AC unmet after a genuine attempt) → OpenClaw sets owner to Codex, records the failure mode under the task. Codex failing → back to Arena for re-decomposition, not a third blind attempt.
- **Scope creep.** Anything discovered outside the task's `Files`/AC goes into `TASKS.md` as a new BLOCKED entry (or `BLOCKERS.md`), not into the current PR.

## 3. Who decides what

| Decision type | Owner | Recorded in |
|---|---|---|
| What to build, in what order, with what AC | Arena | `TASKS.md` |
| Which READY task runs now, by whom, in which worktree | OpenClaw | `TASKS.md` state/owner + `.cursor/EXECUTION_STATUS.md` |
| How to implement within the AC | implementation owner | PR + progress notes |
| Domain facts (amounts, thresholds, deadlines, rule semantics) | Human | `HUMAN-DECISIONS.md` (HD-005 pattern) |
| Merge, deploy, delete, secrets, billing, repo settings | Human | `HUMAN-DECISIONS.md` + GitHub |

Agents may **recommend a default** for a Human decision but never act on it before the outcome is written.

## 4. Data-change protocol (`data/grants/*.json`)

Grant catalog entries are customer-facing eligibility statements. Extra rules apply:

1. A change to any number, date, threshold, rule operator or source URL requires an `HD-` outcome (or an existing DECIDED one) cited in the PR description.
2. Every changed entry gets a new `checkedOn` and at least one `sources` URL that actually states the fact.
3. Re-encoding a rule to a new operator (mechanism change, T-006 style) is allowed without a fact decision **only if** the encoded meaning is identical to the previously documented label; otherwise it is a fact change.
4. Validator (`validateGrant`) must pass; tests that assert per-grant outcomes must be updated *in the same PR* with a one-line justification each.

## 5. Pre-flight (mandatory before `REVIEW`; also run on baseline before starting)

```bash
npm ci
npm run build
for tz in UTC Europe/Stockholm Pacific/Auckland; do
  echo "== TZ=$tz"; TZ=$tz npm test || exit 1
done
node lib/cli.js list >/dev/null
git status --short          # must show only files listed under the task
git grep -n -E 'github_pat_[A-Za-z0-9_]{30,}|ghp_[A-Za-z0-9]{36}|BEGIN (RSA|OPENSSH) PRIVATE KEY' -- . && exit 1 || true   # no real secrets (placeholders like github_pat_xxx are fine)
```

Additional checks by task type:

- **Data change:** `node -e "require('./lib/catalog.js').loadGrants()"` succeeds; diff of `data/` reviewed line-by-line in the PR.
- **New fixture / doc:** no real personal names, e-mail references, or non-public financials (HD-001). Use synthetic companies.
- **API change:** curl the changed endpoint for the happy path and one error path; paste both in the PR.

## 6. Review checklist (Arena, for `review: arena` tasks)

- [ ] Each AC has evidence that I can re-run; I re-ran at least the probes named in the task.
- [ ] No files touched outside the task's list without a logged reason.
- [ ] Public export surface (`src/index.ts`) unchanged unless the AC says otherwise.
- [ ] Docs updated where behaviour changed.
- [ ] No new Human-reserved decision was taken implicitly (facts, deletions, settings).
- [ ] Verdict: `APPROVE` / `REQUEST_CHANGES` with finding IDs, posted in the PR and noted under the task.

## 7. Artefacts and where they live

| Artefact | Location | Committed? |
|---|---|---|
| Audits | `docs/archive/completed/audits/YYYY-MM-DD-arena-audit-NN.md` (stubs under `docs/ai-development/audits/`) | yes, immutable |
| Task registry / blockers / decisions | repo root | yes |
| Status snapshot | `docs/STATUS.md` | yes |
| Session scratch | `.cursor/EXECUTION_STATUS.md` | yes (overwritten each session) |
| Build output | `lib/` | no (git-ignored) |
| Private customer profiles (if HD-001 keeps them) | `data/companies/private/` | no (to be git-ignored by T-008) |

## 8. Changes to this workflow

Proposed by anyone as a `TASKS.md` entry tagged `process`, decided by Arena, acknowledged by the
Human (HD-000 pattern). Version history is the git log of this file.
