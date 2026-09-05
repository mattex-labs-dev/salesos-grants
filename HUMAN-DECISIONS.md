# HUMAN-DECISIONS.md — decisions reserved for the Human

Agents (Arena/OpenClaw) add questions here with a **recommended default** and the tasks they
gate. Agents never act on the default until the Human has written an outcome. Answer inline
under "Outcome" (a one-liner is fine); OpenClaw then flips the gated tasks in `TASKS.md`.

Status values: `OPEN` · `DECIDED` · `DEFERRED`.

---

## HD-000 — Acknowledge governance bootstrap (T-001)

- **Gates:** BL-001 → all tasks
- **Question:** Do `AGENTS.md`, `TASKS.md`, `BLOCKERS.md`, this file, `docs/STATUS.md` and the workflow doc reflect how you want the agents to operate? Anything to add/remove (e.g. a different branch naming scheme, a different escalation threshold than "two failed OpenCode attempts")?
- **Recommended default:** accept as-is; refine after the first two tasks complete.
- **Status:** DECIDED (2026-09-05, Human via Arena session)
- **Outcome:** Accepted as-is. Governance files are the operating baseline; refine after the first tasks land.

## HD-001 — Customer data & personal information in the repository

- **Gates:** BL-006 → T-008 · **Finding:** D-5
- **Evidence:** `docs/background/bidragskartlaggning-formkok.md` names a private individual, references a private e-mail thread (24–25 June 2026), states customer financials (~950 tkr invested, budget 3 MSEK) and four partner companies. `data/companies/formkok.example.json` is the same customer's real profile. `package.json.files` publishes `docs/` and `data/` with the package.
- **Question:** (a) May this data live in this (private) repository at all? (b) May it be *published* with the npm package? (c) Should the profile be replaced by a synthetic fixture in README/tests?
- **Recommended default:** keep the background doc in the repo only if the customer consented; remove `docs/background` from `files`; replace the example profile with a synthetic SME in tests/README (keep the real profile under a git-ignored `data/companies/private/` if still needed for the engagement).
- **Status:** DECIDED (2026-09-05, Human via Arena session)
- **Outcome:** Redact + synthetic fixture: remove `docs/background` (and `data/companies` real profiles) from the published `files` list; replace `formkok.example.json` in README/CLI examples/tests with a synthetic SME; keep the real profile only under git-ignored `data/companies/private/`. Whether the background doc stays in the repo at all: keep for now, not published (revisit if customer consent is not on file).

## HD-002 — Distribution model

- **Gates:** T-003 · **Finding:** B-2
- **Question:** Will SalesOS consume this module via git dependency (`npm i github:GuyverX2/salesos-grants`), a private npm registry, or vendored source? Determines whether a `prepare` script (build on install) or `publishConfig`/release process is needed.
- **Recommended default:** add `"prepare": "npm run build"` now (works for git installs, harmless otherwise); revisit when a registry exists.
- **Status:** OPEN
- **Outcome:** _(pending)_

## HD-003 — Node.js support policy

- **Gates:** BL-004 → T-002, T-003 · **Finding:** B-1
- **Question:** Declare `engines.node >= 20.11` (matches `import.meta.dirname` already used in tests and lets us use `node:test` freely), or keep `>= 18` and rewrite the test to avoid `import.meta.dirname`? Node 18 is end-of-life since April 2025.
- **Recommended default:** `>= 20.11`, `.nvmrc` = `22`, CI matrix `{20, 22}`.
- **Status:** DECIDED (2026-09-05, Human via Arena session)
- **Outcome:** `engines.node >= 20.11`, `.nvmrc` = `22`, CI matrix `{20, 22}`. Keep `import.meta.dirname`; `node:test` allowed.

## HD-004 — Branch protection and required checks on `main`

- **Gates:** BL-003 → T-004 as a merge gate; safe autonomous operation in general
- **Question:** Will you enable branch protection on `main` (require PR, require the CI job from T-004, disallow force-push) once T-004 lands? The integration cannot read or set repository settings (HTTP 403 on `/branches/main/protection`), so this must be done by you in GitHub settings.
- **Recommended default:** yes — require PR + 1 approval (you) + `ci` status check; restrict pushes to `main`.
- **Status:** DECIDED (2026-09-05, Human via Arena session)
- **Outcome:** Yes — after T-004 lands, Human enables protection on `main`: require PR, 1 approval, `ci` status check required, no force-push. Until then no autonomous merge is considered safe. **Superseded by HD-010 (4): protection enabled immediately; the `ci` required-check is added once T-004's amended workflow exists.**

## HD-005 — Domain facts that agents may not invent

- **Gates:** BL-005 → T-006, T-007 · **Findings:** R-3, R-7, D-1, D-2
- **Please confirm or correct each line (source URL welcome):**
  1. **Vinnova Innovativa Startups 2026:** is the employee limit "fewer than 10" (`< 10`) or "at most 10" (`≤ 10`)? Current label says `< 10`, rule says `≤ 10`.
  2. **Interreg ÖKS:** rule to encode — "at least one partner in *another* programme country (SE/DK/NO) than the applicant"? (Currently any non-empty `partnersCountries` passes, so PL/LT/LV partners count.)
  3. **Eurostars:** "≥ 2 independent entities from ≥ 2 Eurostars countries, SME-led" — acceptable to encode as `partnersCountries` containing ≥ 1 Eurostars country other than the applicant's? And is the **call 11 deadline 2026-09-10 14:00 CET** correct (summary currently says it already closed)?
  4. **Horizon Europe cluster 4:** minimum "3 independent legal entities from 3 different member/associated states" — encode as `consortiumSize ≥ 3` **and** `partnersCountries` with ≥ 2 distinct countries other than the applicant's?
  5. **EIC Accelerator:** next full-application cut-off **2026-11-04** — model as `applicationWindow.closes`? (Short applications are rolling.)
  6. **Affärsutvecklingscheckar, Västra Götaland:** is there a 2026 autumn round with known dates? If unknown, we keep prose only.
- **Recommended default:** none — these are facts, not preferences. Until answered, T-006 may implement the *mechanism* (new ops, geography) but T-007 may not change any number or date.
- **Status:** OPEN
- **Outcome:** _(pending)_

## HD-006 — `scripts/publish-github.sh`

- **Gates:** BL-007 → T-009 · **Finding:** B-3
- **Question:** Delete the script (its job is done; it hard-codes `/home/user/...` paths and pushes with a PAT), or keep a rewritten token-free version?
- **Recommended default:** delete; document "how to publish" in README only when HD-002 is decided.
- **Status:** OPEN
- **Outcome:** _(pending)_

## HD-007 — Deployment & API exposure model

- **Gates:** BL-008 → T-010 · **Findings:** R-6, D-4
- **Question:** Will the HTTP API ever be reachable from outside a trusted network (browser → API directly), or always in-process / behind SalesOS's own backend? Determines CORS default, whether an API key is mandatory, and the priority of T-010.
- **Recommended default:** treat as internal sidecar: CORS restricted to a configured origin, optional API key, 1 MB body limit, 400/413 error codes. Priority medium until a host exists.
- **Status:** OPEN
- **Outcome:** _(pending)_

## HD-008 — Where is SalesOS (the host)?

- **Gates:** priority of T-010, T-011 roadmap items; informs HD-002/HD-007
- **Evidence:** `scripts/publish-github.sh` expects `GuyverX2/salesos`; it does not exist on GitHub, and no `/home/user/salesos` checkout exists.
- **Question:** Does a SalesOS host codebase exist elsewhere (another org, local only, not yet started)? Is this module still intended to be embedded in it, or is standalone API/CLI the product for now?
- **Recommended default:** assume standalone for the next 5 tasks; do not build host-integration code until a host exists.
- **Status:** OPEN
- **Outcome:** _(pending)_

## HD-009 — `main` was force-rewritten; how do we integrate?

- **Gates:** BL-010 → merge of `arena/01a06e74-salesos-grants`, T-003, T-004
- **Evidence:** `git rev-list --parents -1 75ea1c2` → single SHA (root commit). `git merge-base --is-ancestor 7141a6e 75ea1c2` → false. GitHub Actions shows run on `f0a3eca` (failure, 22:09:32Z) followed by run on `75ea1c2` (success, 22:10:20Z) — i.e. `main` was replaced twice within a minute of the repo being created, by the same `SalesOS <dev@salesos.local>` identity. New `main` differs from `7141a6e` only by `.github/workflows/ci.yml` (matrix Node 18/20, `push: main` + `pull_request: main`) and a Node-18-compatible `fileURLToPath` in `test/smoke.test.mjs`.
- **Questions:**
  1. Was the force-push intentional (bootstrap tooling squashing history) and is that tooling now retired? If it may run again, no branch is safe to build on.
  2. Integration: (a) rebase this branch onto `75ea1c2` (clean, 2 governance commits replayed — recommended), or (b) merge with `--allow-unrelated-histories` (keeps `7141a6e` reachable; messier)?
  3. Node policy conflict: new `main` CI pins Node 18 and the test now works on 18. HD-003 chose `>= 20.11`. Keep HD-003 (T-004 amends the matrix to `{20, 22}`, T-003 bumps `engines`) — or revert HD-003 to `>= 18` now that the only 18-incompatibility was removed?
- **Recommended default:** (1) confirm retired; (2) rebase — Arena will do it read-safely (governance files only, no conflicts possible since `main` touched no governance file); (3) keep HD-003 `>= 20.11` (Node 18 is EOL; supporting it costs a matrix slot for no user) — T-004 changes to *amend* the existing workflow and adds the TZ matrix.
- **Status:** DECIDED (2026-09-05, Human via Arena session)
- **Outcome:** (1) Force-push was one-time bootstrap tooling, now **retired** — agents may build on `75ea1c2`. (2) **Rebase** — done by Arena 2026-09-05: `arena/01a06e74-salesos-grants` replayed onto `75ea1c2` (3 commits, zero conflicts, governance files byte-identical; verified `git merge-base --is-ancestor origin/main HEAD`). (3) **Keep HD-003** (`>= 20.11`); T-004 amends the existing workflow matrix to `{20, 22}` + TZ matrix.

## HD-010 — Unregistered actor pushing production artefacts straight to `main` (BL-011)

- **Gates:** BL-011 → all merges; T-004; T-013 (revert PR)
- **Evidence (2026-09-05, all verifiable with `git log origin/main` and `gh api …/commits/<sha>`):**
  - `32acea7` 03:21:09Z — `Arena Agent <agent@arena.local>` — `ops: deploy-sidecar.sh + systemd unit (pin 75ea1c2, localhost-only)`. Unsigned; `author.login = none`.
  - `19cbd02` 03:50:58Z — same identity — `chore(vscode): tasks, launch-profiler, …`. Unsigned; adds README text claiming debug server on `http://127.0.0.1:3100`.
  - `gh api repos/GuyverX2/salesos-grants/collaborators` → only `GuyverX2` (admin). No other human or bot has push rights → the pushes use the owner's own credentials.
  - Both pushes bypass `AGENTS.md` §3 rules 2, 3, 7 (claim before work; never push to `main`; production/deploy is Human-only) that the Human accepted in HD-000 minutes earlier.
  - The script references `salesos:docs/design/grants-fas1-implementation-checklist.v1.md` and "design D1" — a repository that does not exist on GitHub (HD-008). Someone has a local `salesos` checkout with a design process the agents here cannot see.
  - **Bind verification:** built `32acea7` in a throwaway worktree, ran the unit's exact `ExecStart` → `SalesOS Grants API listening on http://0.0.0.0:3100`; `ss -ltn` → `LISTEN 0.0.0.0:3100`. The "localhost-only, fail-closed" claim is false. `src/cli.ts` parses only `--lang/--out/--port`; `src/api/server.ts:156` defaults host to `'0.0.0.0'`.
- **Questions:**
  1. **Who/what is `agent@arena.local`?** Another agent session (Cursor/OpenClaw/OpenCode/Codex) running on your machine with your git credentials? If so, which tool, and can you point it at this repo's `TASKS.md` instead of letting it push to `main`?
  2. **Revert `32acea7` (deploy script) via PR?** Recommended: yes — revert now, re-land through T-010 once a real `--host` flag exists and the unit binds `127.0.0.1` for real, with a test that asserts the bind address. (Arena has prepared the revert branch, see T-013 — Human merges.)
  3. **Keep `19cbd02` (`.vscode/`)?** Harmless tooling; recommended: keep, but T-011 must fix the README "127.0.0.1:3100" claim (it is `0.0.0.0`).
  4. **Enable PR-only branch protection on `main` today** (HD-004 upgraded from "after T-004" to "now")? Required PR + 1 approval, no force-push, include administrators. This is the only control that actually stops the pattern; nothing agents can do substitutes for it.
- **Recommended default:** (1) identify and re-route; (2) revert via PR; (3) keep + fix README in T-011; (4) enable protection now.
- **Status:** PARTIALLY DECIDED (2026-09-05, Human via Arena session) — Q1, Q2, Q4 answered; Q3 defaults
- **Outcome:**
  1. `agent@arena.local` is **another agent tool the Human runs locally** (Cursor/OpenClaw/other) with the Human's git credentials. Human will stop it or point it at `TASKS.md`. Until that is confirmed done, OpenClaw verifies `origin/main` tip author before cutting any worktree (BL-011 stays open as a *process* guard, downgraded from critical once protection is on).
  2. Revert `32acea7`: **yes** — Human merges PR #1 personally (Arena offered to merge under an explicit exception; Human chose to keep the gate). Re-landing is T-010's AC.
  3. Keep `19cbd02` (`.vscode/`): default accepted — keep; README `127.0.0.1` claim fixed in T-011.
  4. Branch protection on `main`: **Human enables now** (require PR, 1 approval, no force-push, include admins). HD-004 is thereby superseded — protection no longer waits for T-004.
- **Follow-up for the Human:** tell the other agent tool that this repo's process is `AGENTS.md`/`TASKS.md`; if it needs a role, it is *not* Arena (that role is this session) — most likely OpenCode or OpenClaw.

---

## Decided

| ID | Date | Outcome (short) |
|---|---|---|
| HD-000 | 2026-09-05 | Governance accepted as-is |
| HD-003 | 2026-09-05 | Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` |
| HD-001 | 2026-09-05 | Redact from package + synthetic fixture; real profile git-ignored |
| HD-004 | 2026-09-05 | Branch protection on `main` after T-004 (PR + approval + `ci` check) |
| HD-009 | 2026-09-05 | Rewrite tooling retired; branch rebased onto `75ea1c2`; HD-003 kept |
| HD-010 | 2026-09-05 | Pusher = Human's other agent tool (to be re-routed); revert via PR #1 (Human merges); `.vscode` kept; protection on `main` **now** (supersedes HD-004 timing) |
