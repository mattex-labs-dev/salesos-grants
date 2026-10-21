# HUMAN-DECISIONS.md — decisions reserved for the Human

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-21 — HD-014 retains the restricted standalone deployment posture;
> later Human clarification explicitly requires an OPTIONAL SalesOS module integration.
> Standalone runtime writes and live dispatch remain separate, OFF-by-default decisions. **HD-016
> is DECIDED** (2026-09-11). **HD-017 is DECIDED**: target host `grants.salesos.se`. The remaining
> hosted-CI runner/billing issue is external and tracked in `BLOCKERS.md` (BL-003/BL-014). Historical
> answer sheet: [`docs/status/answers-needed-2026-09-18.md`](docs/status/answers-needed-2026-09-18.md).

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

## HD-002 — Distribution model + package contents

- **Gates:** T-003 (wider distribution model), BL-013(3) (`web/` package shipping) · **Finding:** B-2 / BL-013
- **Evidence:** T-003's safe default has already landed (`"prepare": "npm run build"`) and works for git installs. PR #2 later added the agent console under `web/` including ~2.9 MB of media; T-008's tightened `package.json.files[]` still publishes only `lib`, `data/grants`, `README.md`, `LICENSE`, so `web/`, `docs/`, runtime data and company profiles are currently **not** included in npm/git-install tarballs unless a consumer installs from the full repository checkout.
- **Question:** Will SalesOS consume this module via git dependency (`npm i github:GuyverX2/salesos-grants`), a private npm registry, or vendored source? Should the browser agent console assets in `web/` be shipped in the npm package, or remain repo/runtime-only until a host packaging story exists?
- **Recommended default:** keep `prepare`; keep `package.json.files[]` tight (do **not** ship `web/` or `docs` in npm yet); revisit when a registry/host exists and web asset delivery is specified.
- **Status:** DECIDED (2026-09-06, Human via Arena session — “godkänn allt”)
- **Outcome:** Approved: SalesOS consumes the module via git dependency (`npm i github:GuyverX2/salesos-grants`); `prepare` builds `lib/` on install. Packaging sub-question from BL-013: keep `package.json.files[]` tight (`lib`, `data/grants`, README, LICENSE); do **not** ship `web/` or `docs/` in npm yet. Console assets remain repo/runtime-only until a host packaging story exists.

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
- **Arena source check (2026-09-05, primary sources fetched; nothing in `data/` changed):**

| # | Item | Catalog says (`data/grants/2026.json`) | Primary source says | Verdict |
|---|---|---|---|---|
| 1a | Innovativa Startups 2026 — **opening date** | `opens: 2026-09-01` | vinnova.se/e/innovativa-startups/innovativa-startups-2026: **"Öppnar den 12 oktober 2026"** — "Vi uppdaterar processen för utlysningen. Därför har vi skjutit fram öppningsdatum till den 12 oktober." Closes **12 jan 2027 kl 14:00**; beslut 23 mars 2027; projektstart senast 1 apr 2027 | **❌ WRONG — not caught by the audit.** Engine currently tells customers the call is open with 131 days left; it is *not open yet*. Fix: `opens: 2026-10-12`, keep `closes: 2027-01-12`, update summary/note. |
| 1b | Innovativa Startups — employee limit | label "Färre än 10", op `lte 10` | Vinnova: **"max 10 anställda"** (≤ 10). LU/Bidragskollen secondary pages say "färre än 10" — secondary sources are wrong. | Keep `lte 10`; **fix label** to "Max 10 anställda / At most 10 employees". |
| 1c | Innovativa Startups — company age | no rule | Vinnova: "Svenska aktiebolag som är **högst 10 år gamla**" | **Missing hard rule.** Add `foundedYear gte <callYear−10>` (needs a relative-date op, or encode as `foundedYear gte 2016` with `checkedOn` caveat). Also "ingen vinstutdelning" confirmed (R-1 fix stands). |
| 2 | Interreg ÖKS — partner rule | `partnersCountries exists` (hard) | interreg-oks.eu 2026:2: programme geography SE/DK/NO (specific regions: Skåne, Halland, **Västra Götaland**, Hovedstaden, Sjælland, Nordjylland, Midtjylland, Østfold, Akershus, Oslo, Vestfold, Buskerud, Telemark, Agder). Cross-border → partner from **another programme country** than the applicant. **Funding rate: 60 % SE/DK partners, 50 % NO** (catalog says 0.5). Window 10 aug – 11 sep 2026 confirmed. Innovation-area budget only ~1 M€ left, "mycket hård konkurrens". | Encode as `countIn(partnersCountries, [SE,DK,NO] minus applicant country) ≥ 1` (hard). **Fix `fundingRate` → 0.6** (SE applicant) with note. Add watchFor about ~1 M€ remaining. |
| 3a | Eurostars — consortium rule | `partnersCountries exists` (hard) + `employees lte 250` (soft) | eurekanetwork.org call 11: ≥ 2 independent entities; entities from **≥ 2 Eurostars countries, ≥ 1 from EU/HE-associated country**; SME-led from a Eurostars country; SME budget ≥ 50 %; no participant/country > 70 %; ≤ 36 months; civil only. PL/LT/LV are Eurostars countries (listed). | Encode `countIn(partnersCountries, EUROSTARS_COUNTRIES minus applicant) ≥ 1` (hard) + keep SME soft rule. Formkök's PL/LT/LV partners **do** satisfy this — engine's `eligible` for Eurostars was right for the wrong reason. |
| 3b | Eurostars call 11 — deadline | summary: "Call 11 **stängde** 10 sep 2026"; no `applicationWindow` | Vinnova + Eureka: opens 9 jul 2026, **closes 10 sep 2026 kl 14:00 CET**, beslut 17 dec 2026. Up to 5 MSEK / 2 MSEK cap without Swedish SME confirmed. | Add `applicationWindow {opens: 2026-07-09, closes: 2026-09-10}`; fix tense. (Closes in 5 days — customer-relevant *now*.) |
| 4 | Horizon Europe — consortium | `consortiumSize gte 3` (hard) | General Annexes rule: **3 independent legal entities in 3 different countries, ≥ 1 in an EU Member State, ≥ 2 others in different MS/Associated Countries**. | Encode as `consortiumSize ≥ 3` **and** `countIn(partnersCountries, EU_MS ∪ HE_ASSOC minus applicant) ≥ 2` (hard). |
| 5 | EIC Accelerator — cut-offs | prose only ("nästa: 4 nov 2026") | 2026 Work Programme: full-application cut-offs **7 Jan, 4 Mar, 6 May, 8 Jul, 2 Sep, 4 Nov 2026**; short application rolling; grant ≤ 2.5 M€, equity 1–10 M€ (catalog says 1–15 M€ — 15 M€ is the STEP Scale-Up ceiling, not standard Accelerator). TRL 6–8 for grant component (catalog rule `trlEstimate gte 5`). | Add `applicationWindow {closes: 2026-11-04}` + note "recurring cut-offs". **Fix equity range → 1–10 M€.** Consider raising TRL hard rule to 6 (Human call). |
| 6 | Affärsutvecklingscheckar — VGR | generic national entry: `employees 1–49`, `revenue 1–100 MSEK`, `stateAid ≤ 2 MSEK`, `fundingRate 0.5`, amount 50–250 kSEK, no window | vgregion.se (Digitaliseringscheck): **max 249 employees (SME)**, "bör ha minst två helårsanställda och **3 MSEK nettoomsättning**", "företag med 10–49 anställda prioriteras", min two annual reports, max 250 kSEK / 50 % / min 50 kSEK requested, **rolling applications all year** (no handling 15 jun–15 aug, 15 dec–15 jan), via minansokan.se. Older pages: primarily targets companies **outside the Göteborg area** (Göteborg, Partille, Mölndal, Kungälv, Lerum, Härryda, Stenungsund, Öckerö) — **must be confirmed on current page** (not on the 2026 page text I fetched). Separate Internationaliseringscheck exists. | The catalog's "Region Stockholm 7–27 sep" window and 1–100 MSEK revenue band are *Stockholm's* rules, not VGR's. For a Gothenburg customer the relevant entries are **VGR Digitaliseringscheck** and **VGR Internationaliseringscheck** (rolling). Recommend: split into region-specific entries (T-007), add `region` rule, revenue ≥ 3 MSEK soft, 2 annual reports (needs `foundedYear`/`annualReports` field). **Human to confirm the Göteborg-area exclusion** — Formkök is in Göteborg; if it still applies, the "snabbast vinst" recommendation in `docs/background` is wrong for this customer. |

- **Questions for the Human (confirm/correct each row; a ✔ per row is enough):**
  1. Accept 1a–1c (opening 12 Oct, label ≤ 10, add ≤ 10-years rule)?
  2. Accept 2 (partner from another programme country; fundingRate 0.6 for SE)?
  3. Accept 3a–3b (Eurostars encoding + window 9 Jul–10 Sep 2026)?
  4. Accept 4 (Horizon 3-country rule)?
  5. Accept 5 (EIC window 4 Nov; equity 1–10 M€; TRL rule 5 → 6?)
  6. **Does the VGR Göteborg-area exclusion still apply in 2026?** (Decides whether affärsutvecklingscheck is a phase-1 recommendation for Göteborg customers at all.)
- **Recommended default:** accept rows 1–5 as verified against primary sources; row 6 requires a call/e-mail to `foretagsfinansiering@vgregion.se` — agents cannot resolve it.
- **Status:** DECIDED (rows 1–5 on 2026-09-05; row 6 on 2026-09-07 via PR #6)
- **Outcome (rows 1–5, confirmed):**
  1. ✔ Innovativa Startups: opening **2026-10-12**, label ≤ 10 anställda, add ≤ 10-years company-age rule.
  2. ✔ Interreg ÖKS: partner from **another** programme country (SE/DK/NO ∖ applicant), hard; `fundingRate` 0.6 for SE (+ note 50 % NO).
  3. ✔ Eurostars: consortium encoding per 3a; window 2026-07-09 → 2026-09-10.
  4. ✔ Horizon Europe: 3-country rule (consortiumSize ≥ 3 ∧ ≥ 2 partner countries in EU ∪ HE-associated besides applicant).
  5. ✔ EIC Accelerator: cut-off 2026-11-04 as window; equity 1–10 M€; TRL rule 5 → 6 is the Human's call in T-007's PR.
- **Outcome (row 6):** Göteborg-area exclusion is **not** encoded. Evidence recorded via PR #6: the older exclusion wording is absent from the 2026 VGR pages that were used for the current catalog rows. Both VGR entries keep a customer-visible `watchFor` notice telling the user to verify with the case officer; revisit only if VGR publishes/answers a current exclusion rule.
- **Gating consequence:** T-006/T-007/T-019 are no longer fact-blocked by HD-005. No Göteborg exclusion is encoded in current rules.

## HD-006 — `scripts/publish-github.sh`

- **Gates:** BL-007 → T-009 · **Finding:** B-3
- **Question:** Delete the script (its job is done; it hard-codes `/home/user/...` paths and pushes with a PAT), or keep a rewritten token-free version?
- **Recommended default:** delete; document "how to publish" in README only when HD-002 is decided.
- **Status:** DECIDED (2026-09-06, Human via Arena session — “godkänn allt”)
- **Outcome:** Approved: delete the script. Implemented by T-009/PR #6 (`git rm scripts/publish-github.sh`). README contains no obsolete publish flow; distribution is the HD-002 git-dependency flow.

## HD-007 — Deployment & API exposure model

- **Gates:** BL-008 → T-010 · **Findings:** R-6, D-4
- **Question:** Will the HTTP API ever be reachable from outside a trusted network (browser → API directly), or always in-process / behind SalesOS's own backend? Determines CORS default, whether an API key is mandatory, and the priority of T-010.
- **Recommended default:** treat as internal sidecar: CORS restricted to a configured origin, optional API key, 1 MB body limit, 400/413 error codes. Priority medium until a host exists.
- **Status:** DECIDED (2026-09-06, Human via Arena session — “godkänn allt”)
- **Outcome:** Approved as internal sidecar. Implemented by T-010/PR #6: malformed JSON/non-object/incomplete `company`/unknown `lang` on `/v1/*` → 400; default 1 MiB body limit via `SALESOS_GRANTS_MAX_BODY_BYTES` → 413; CORS via `SALESOS_GRANTS_CORS_ORIGIN`; optional `SALESOS_GRANTS_API_KEY` enforced on `/v1/*` with `x-api-key` when set; `/` and `/health` exempt; default bind `127.0.0.1` with `--host`/`SALESOS_GRANTS_HOST` override. Deploy script is not re-landed; production deployment stays Human-owned.

## HD-008 — Where is SalesOS (the host)?

- **Gates:** priority of T-010, T-011 roadmap items; informs HD-002/HD-007
- **Evidence:** `scripts/publish-github.sh` expected `GuyverX2/salesos`; it does not exist on GitHub, and no `/home/user/salesos` checkout exists in this sandbox.
- **Question:** Does a SalesOS host codebase exist elsewhere (another org, local only, not yet started)? Is this module still intended to be embedded in it, or is standalone API/CLI the product for now?
- **Recommended default:** assume standalone for the next 5 tasks; do not build host-integration code until a host exists.
- **Status:** DECIDED (2026-09-06, Human via Arena session — “godkänn allt”)
- **Outcome:** Approved: standalone API/console/CLI is the product for now; no host-integration code until the host codebase location and a CRM contract (schema, payload example, contract test) exist. Evidence also recorded 2026-09-06: SalesOS host runs on a Hetzner VPS, but its code location is still unknown. Keep the plugin/API surface stable.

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

## HD-011 — PR #2 (`feat: agent console, pipeline and deadline radar`): adopt, rework, or close?

- **Gates:** BL-012 → any merge of PR #2; board integrity
- **Evidence (2026-09-05, Arena session 01a071b9):** PR #2 (head `arena/01a06ff0-salesos-grants`, one commit `6792c41`, opened 2026-09-05 12:31 UTC) adds ~2 300 lines across `src/agents.ts`, `src/engine/{briefing,completeness,reminders}.ts`, `src/persist.ts`, a larger `src/api/server.ts` + `src/api/static.ts`, a `web/` console (incl. ~2.9 MB of jpg/png/mp3 assets), two synthetic companies, and a partial boolean-`eq` fix in `src/engine/match.ts`. No `TASKS.md` entry covers this work; it was never claimed per AGENTS.md §3.2. It overlaps **T-002** (deadline radar/reminders), **T-006** (boolean `eq` — partial, and with a coercion choice the T-006 spec now rejects), **T-008** (synthetic companies, but tests/README still use the real `formkok` profile) and **T-010** (API surface). Its engine semantics were not reviewed by Arena; its assets are unreviewed binaries. (3-way-merge note: merging it would *not* re-introduce the T-013-reverted deploy script nor delete governance files — those land from `main`'s side of the merge.)
- **Questions:** (1) Close PR #2 un-merged? (2) …or keep it open as reference material while the real tasks (T-002/T-006/T-008/T-010) land, then close? (3) Should any of its concepts (web console, pipeline persistence, audio briefing) become new `BLOCKED` tasks?
- **Recommended default:** (2) — do not merge; salvage nothing directly; create tasks later if the product wants them. The board's sequencing (T-008 → T-002, both from `origin/main`) is unaffected.
- **Status:** DECIDED (by Human action 2026-09-06 — PR #2 merged 2026-09-05 22:35 UTC)
- **Outcome:** PR #2 was merged (main `2e5e640`). The Arena-assessed risks were real but localised: the rejected 0/1-coercion (`asBool`) reached main and is present there **until PR #3 merges** (PR #3's merge commit `0950902` removes it again per the T-006 binding spec while keeping PR #2's features: agent console, persistence, reminders/ICS/webhook dry-run, strategy, aid headroom, outcomes/ScoreWeights, checklists, two synthetic profiles, API routes + static web). Merge-resolution policy documented in TASKS.md §"Integrering av PR #2". The unanswered product questions (web console scope, npm shipping of `web/` vs `files[]` tightening from T-008) are gathered under BL-013.

---

## HD-012 — D11 nordic catalogs: file layout, currency, first encoding batch (T-020)

- **Gates:** T-020 WP5–WP6 (encoding + any schema delta). WP0 (utredningsupplägg) och WP1–WP3 (källblad) är **inte** gated — de skriver inget i `data/`.
- **Evidence:** `docs/design/d11-nordic-catalog-investigation.v1.md` (WP0), `docs/design/d11-sources-dk.md` (WP1), `docs/design/d11-sources-no.md` (WP2), `docs/design/d11-sources-fi.md` (WP3), `docs/design/d11-hd012-decision-pack.md` (sammanfattat beslutsunderlag). Validatorn avvisar `amount.currency` ∉ {SEK, EUR}; profilfält och de minimis är SEK; deadlines räknas i Europe/Stockholm; `test/catalog.test.mjs` låser `grants.length === 14`.
- **Questions:**
  1. **SE-filnamn:** behåll `data/grants/2026.json` och lägg till `dk|no|fi-2026.json`, eller döp om SE till `se-2026.json` nu?
  2. **Valuta i `amount`:** (a) utöka enum med `DKK`/`NOK` i en schema-PR före första posten, (b) skriv lokala belopp bara i `amount.note` tills vidare, (c) tvinga EUR med agent-omräkning (avråds — påhittad FX)?
  3. **Profiltrösklar** i DKK/NOK mot SEK-fält: text-i-`watchFor` i v1, eller vänta med hela posten tills valutafält finns?
  4. **Finland-tidszon:** behåll Europe/Stockholm för alla windows och dokumentera FI-offset i `note`, eller bygg zonsupport i `deadlines.ts` först?
  5. **EU-dedup:** delade program (Eurostars/EIC/Horisont/DIGITAL) stannar i `2026.json`; landfiler = nationellt/regionalt/skatt. ✔?
  6. **Första batch efter källblad:** max tre flaggskepp per land (planen §4 Q6), eller annan lista?
- **Recommended default:** (1) behåll `2026.json`; (2b) note-only tills schema-PR, inga FX-tal; (3) `watchFor`-text i v1, inga påhittade `lte` mot SEK; (4) Stockholm-zon + FI-not, ingen motorändring; (5) ja, duplicera inte EU; (6) ja, max tre per land efter per-rad ✔ — nuvarande rekommenderade första kandidatlista från WP1–WP3: **DK Innobooster**, **NO Innovasjonskontrakter + SkatteFUNN** (IPN som möjlig tredje), **FI Sprint** (regional `yrityksen kehittämisavustus` separat senare).
- **Status:** DECIDED (2026-09-07, Human via Arena session)
- **Outcome:**
  1. **Filnamn:** behåll `data/grants/2026.json`; lägg till landfiler `dk|no|fi-2026.json` när modellförkraven är klara.
  2. **Valuta i `amount`:** gå **inte** via `amount.note` eller agent-FX; vänta på en full modell för strukturerade lokala valutor.
  3. **Profiltrösklar:** vänta på full modell; inga påhittade jämförelser mellan DKK/NOK/EUR och dagens SEK-fält.
  4. **Finland-tidszon:** vänta på full modell; ingen note-only-genväg som ersättning för riktig tidszonsupport.
  5. **EU-dedup:** ja — delade EU-program stannar i `2026.json`; landfiler används för nationellt/regionalt/skatt.
  6. **Första batch när modellen är klar:** agenten väljer enligt underlaget — **DK Innobooster**, **NO Innovasjonskontrakter + SkatteFUNN**, **FI Sprint** som första rekommenderade uppsättning.
- **Gating consequence:** HD-012 är nu stängd. I PR #7:s ursprungliga register flyttades kodningen vidare till **T-021** (modellförkrav först, därefter återupptas T-020 WP6 med första nordiska rader). I PR #4:s v2-register är samma modellförkrav remappat till **T-029** eftersom T-021 redan är September-katalogexpansionen.

---

## HD-013 — Confirm September 2026 catalog expansion facts (T-021)

- **Gates:** BL-016 → T-021
- **Question:** Which of the researched opportunities may agents encode in `data/grants/2026.json`? A ✔/✘ per candidate is enough. Agents will not change grant data until this has an explicit outcome.
- **Evidence (official sources fetched 2026-09-07; no data changed):**

| # | Candidate | Official-source facts found | Proposed catalog treatment | Needs Human confirmation |
|---|---|---|---|---|
| 1 | Vinnova — Test och demo för SMF 2026 | Vinnova page: closes **8 sep 2026 kl 14:00**; SMEs can apply as sole project party; must buy external test/demo or innovation-support services; max **1 Mkr** and up to **70 %** of eligible costs; decision 3 nov 2026; project start 10–24 nov 2026; project end latest 15 dec 2027. Source: `https://www.vinnova.se/e/utlysning-2026-01600/test-och-demo-for-sma-och-medelstora-foretag-2026` | Add active Phase-1 national entry `vinnova-test-demo-smf-2026` with `applicationWindow` 2026-06-02 → 2026-09-08, amount max 1 Mkr, `fundingRate: 0.7`, hard obvious-SME gate (`employees <= 250`), soft readiness gate (`hasPrototype === true`) and watchFor caveats for external services, solo applicant and the Article 28 / 220 k€ innovation-support cap. | Confirm this encoding is acceptable despite the engine not modelling full EU SME turnover/balance thresholds or the Art. 28 cap. |
| 2 | Energimyndigheten — Clean Energy Transition Partnership 2026 | Energimyndigheten page: step-1 deadline **8 okt 2026 kl 14:00 CEST**, step-2 deadline **11 mar 2027 kl 14:00 CEST** by invitation; Swedish budget envelope **100 Mkr / 10 M€**; companies, universities/research institutes, public actors and NGOs with legal persons active in Sweden may apply; consortium with partners from at least two other countries; historically Swedish grants often 3–9 Mkr. Source: `https://www.energimyndigheten.se/utlysningar/clean-energy-transition-partnership-utlysning-2026/` | Add Phase-3 EU/international energy R&I entry `energimyndigheten-cetpartnership-2026` with hard partner-country rule `countIn(partnersCountries, [ANY], min: 2, excludeApplicantCountry: true)`, energy/climate fitTags and watchFor module restrictions. | Confirm it belongs in this SME-oriented catalog and that the simplified partner rule is acceptable. |
| 3 | LIFE — LIFE-2026-CET-INDUSTRY | CINEA page: status open; deadline **16 sep 2026 17:00 CEST**; LIFE 2026 calls have >€600m across areas; topic supports clean-energy transition of European industry and businesses. Source: `https://cinea.ec.europa.eu/funding-opportunities/calls-proposals/supporting-clean-energy-transition-european-industry-and-businesses-0_en` | Do **not** add as an active entry until the full topic text/eligibility is reviewed; possible watch/advisory entry only. | Decide whether agents should research and encode this now or leave it out. |
| 4 | I3 Instrument 2026 — INV1/INV2a | EISMEA pages: `I3-2026-INV1` open until **12 nov 2026 17:00 CET**, budget **€28.2m**; business investment cases start at **TRL 6**, SMEs should have clear deployment/scale-up role, FSTP threshold up to **€100k**. `INV2a` search result indicates similar SME/FSTP logic with budget **€30.2m**. Source: `https://eismea.ec.europa.eu/funding-opportunities/calls-proposals/interregional-innovation-investments-strand-1-i3-2026-inv1_en` | Do **not** add as a direct SME grant without deeper call-text review; candidate watch/advisory entry for regional-ecosystem consortia. | Decide whether this is in product scope. |
| 5 | Klimatklivet 2026/2027 | Naturvårdsverket page: 2026 open round 2 closed 4 sep 2026; remaining 2026 round is public charging infrastructure 19 okt–6 nov; 2027 dates are preliminary. Source: `https://www.naturvardsverket.se/amnesomraden/klimatomstallningen/klimatklivet/klimatklivets-ansokningsomgangar/` | No generic active entry right now; possible recurring climate-investment watch item if product wants non-digital climate CAPEX grants. | Decide whether to include beyond the current digital/innovation SME focus. |
| 6 | Innovation Fund IF26 / IF25 | CINEA/DG CLIMA: IF25 NZT is **closed** (deadline 23 apr 2026); IF26 stakeholder materials say IF26 NZT/Maritime/SME calls are planned for publication in **Dec 2026**, SME cut-offs expected around Mar/Sep 2027, but no official call is published yet. Sources: `https://cinea.ec.europa.eu/funding-opportunities/calls-proposals/innovation-fund-2025-net-zero-technologies-call_en`, `https://climate.ec.europa.eu/citizens-stakeholders/events/innovation-fund-stakeholder-consultation-event-if26-calls-proposals-2026-06-19_en` | Do **not** add IF25 as active. IF26 can only be a watch item with “planned, not published” wording. | Confirm whether a watch item is useful or whether to wait for the actual call page. |

- **Recommended default:** approve candidates **1–2 only** for T-021 implementation; leave 3–6 as watch/research backlog until full call text or product-scope decisions exist.
- **Status:** DECIDED (2026-09-07, Human via Arena ask_user)
- **Outcome:** Human chose the recommended default: approve candidates **1–2 only** for T-021 implementation (Vinnova Test och demo för SMF 2026 + Energimyndigheten CETPartnership 2026). Leave candidates 3–6 as watch/research backlog until full call text or product-scope decisions exist.

---


## HD-014 — SalesOS host/CRM contract for live integration (T-014)

- **Newer Human clarification (2026-10-21; supersedes the 2026-10-10 exclusion of integration):**
  Grants must remain an independently usable product AND be optionally connectable/activatable
  inside SalesOS. This is already implemented at the SalesOS boundary: the SalesOS-owned Grants
  proxy, CRM integration and tenant/profile entitlement (grants, default disabled) call the
  standalone Grants API via a versioned contract and an internal API key. The sidecar continues
  to own the catalog, matcher and draft generation. Do NOT migrate or duplicate the engine,
  add Grants-owned tenant/RBAC controls, or automatically sync the sidecar local JSON runtime
  to the SalesOS database. SalesOS may record its own scoped CRM tasks, saved matches and outcomes
  only when an explicitly entitled user invokes those actions. The T-051 in-process host adapter,
  SALESOS_GRANTS_RUNTIME_WRITES_ENABLED and SALESOS_GRANTS_LIVE_DISPATCH_ENABLED stay OFF
  unless individually approved. No blanket tenant activation or real outbound is authorized.
  **Older October 10 standalone-only wording below is retained as historical context.**

- **Gates:** T-014 and any future live SalesOS persistence/webhook/customer-data wiring. T-026 is a docs-only decision pack that may proceed before this is answered.
- **Evidence:** HD-008 decided the current product remains standalone for now. PR #2 delivered local `data/runtime` persistence and local reminder/console features, but `TASKS.md` still lists the remaining T-014 scope as a channel to SalesOS data rather than file-based runtime storage. No host repository, CRM object model, auth boundary, retention policy or live webhook target is specified in this repo. T-026 prepared the decision pack at `docs/design/salesos-host-contract.v1.md`.
- **Question:** What is the intended SalesOS integration contract?
  1. Host location: same repo, another SalesOS repo/service, or external CRM?
  2. Persistence: file runtime, database table, API adapter, or CRM object?
  3. Auth/secrets: who owns credentials and how are they injected without repo secrets?
  4. Data boundary: which company/application fields may be stored or transmitted?
  5. Live dispatch: are non-dry-run webhooks allowed, and what retry/idempotency contract is required?
- **Recommended default:** keep `salesos-grants` standalone; do not wire live SalesOS persistence or non-dry-run dispatch yet. First create a narrow adapter/contract document, then implement behind explicit config with no secrets committed.
- **Status:** DECIDED (2026-10-10)
- **Outcome (Human, 2026-10-10):** Keep `salesos-grants` a restricted standalone sidecar. Continue
  using its local JSON runtime on a persistent volume and the shared API key from the host secret
  store for trusted operators. Do not add SalesOS/CRM writes, per-user authentication/RBAC, or
  tenant isolation to this service. Keep `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0`; previews remain
  available. Use loopback behind the TLS-terminating proxy for the planned `grants.salesos.se`
  deployment. The host adapter remains dormant behind its default-OFF capability flag. This decision
  authorizes only the single-sidecar/trusted-operator model; it does not claim multi-user or
  multi-tenant production readiness.
- **Effect:** T-014 (SalesOS persistence/channel integration) is deferred; no live integration or
  migration is authorized. The runtime volume may contain sensitive company/application data and
  must be protected/backed up as operator-managed state; it is not the SalesOS system of record.
- **Historical log 2026-09-11 (Human, `keep_waiting`):** the Human previously chose to keep this
  blocked and work on unblocked items. This 2026-10-10 outcome supersedes that wait and resolves the
  standalone-vs-integration scope; it does not authorize a future CRM integration or live dispatch.

---

## HD-015 — D11 andra nordiska batchen: shortlist, regionalt FI, Eurostars-not (T-035)

- **Gates:** any second Nordic encoding batch (ev. T-036) and the Eurostars watchFor/source change.
- **Evidence:** `docs/design/d11-sources-second-batch.md` (T-035, all primary pages fetched/re-verified 2026-09-07): NO IPN Industri og tjenestenæringer 2026 (aktiv, löpande, 1–16 M NOK, 12–48 månader, projektstart 15 apr 2026–15 apr 2027) and Business Finland R&D funding for SMEs/midcaps (continuous, SME ≤ 50 M€/43 M€ or midcap ≤ 300 M€ group turnover, grants 40–60 % by size/content) are structurally encodable with the merged T-029 model. FI regional `yrityksen kehittämisavustus` has forked into three parallel 2026 tracks (EAKR hakujaksot incl. 2.9–30.11, Vakka-Suomi erillishaku 2.4–30.9, ReArm 15.4–31.10) with per-maakunta lines and no region vocabulary exists yet. DK re-scout found no new national SMF flagship (advisory check closes 8 Sep 2026; defence/cluster items niche). BF DTA has no verified open call page; NIY most likely stays closed.
- **Questions:**
  1. Second batch shortlist: encode **NO IPN** + **FI Business Finland R&D (SMF/midcap)** as the next two rows?
  2. FI regional track: encode now, or defer to a dedicated region-scoped task?
  3. If regional FI is encoded later: canonical region tokens = established English names where they exist (`Satakunta`, `Southwest Finland`), Finnish otherwise, documented in DATA-MODEL, one row per region × track with strict `region` `eq` (T-019 pattern)?
  4. Eurostars DK national cap (EUR 300k per Danish partner / 500k total): add one watchFor sentence (sv/en) + IFD URL to the existing `eurostars` row — no new row, text speaks to the next call?
  5. DK second batch: confirm fail-closed (no new DK row now), keeping the advisory check and defence collaboration on the watchlist?
- **Recommended default:** 1 = yes (both rows); 2 = defer regional FI; 3 = yes (English-name canonical tokens); 4 = yes; 5 = yes.
- **Status:** DECIDED (2026-09-08, Human via Arena session)

### Prepared encoding (T-036, 2026-09-08) — per-row facts for ✔/✘

All three primary pages were re-fetched on **2026-09-08** immediately before encoding.
`checkedOn` = `2026-09-08` on every touched row.

**Row A — `no-ipn-industri-og-tjenester-2026`** (Q1) · source:
`https://www.forskningsradet.no/utlysninger/2026/innovasjonsprosjekt-naringslivet-industri-og-tjenestenaringer/`

| Field | Encoded value | Source text (2026-09-08) |
|---|---|---|
| `type` / `geography` | `national` · `["NO"]` | Utlysning rettet mot norsk næringsliv |
| `amount` | min 1 000 000, max 16 000 000, `NOK` | «Støttegrenser Kr 1 000 000-16 000 000» |
| `amount.note` | 678 MNOK frame; share depends on size + IF/EU classification | «Antatt tilgjengelige midler Kr 678 000 000» |
| `durationMonths` | 12–48 | «Prosjektvarighet 12-48 måneder» |
| `applicationWindow` | `opens 2026-04-15`, `Europe/Oslo`, **no `closes`** | «Søknadsfrist Løpende» · «Status Aktiv» · earliest start 15 apr 2026, latest 15 apr 2027 |
| `fundingRate` | **omitted** | no single percentage is published |
| `eligibility` | one **soft** `partnersCountries exists` rule labelled partner-OR-R&D-provider | «minst én samarbeidspartner (norsk bedrift) eller kjøper inn oppdragsforskning fra minst én FoU-leverandør» |
| `watchFor` | Foretaksregisteret + economic activity in Norway; sole proprietors cannot be project owner; independence; incentive effect; thematic limits; 40 MNOK circular earmark; 15 % less-research-intensive set-aside; Norwegian text legally binding | direct quotes on the page |

**Row B — `fi-bf-rd-smf-2026`** (Q1) · source:
`https://www.businessfinland.fi/en/services/funding/funding-services/research-and-development-funding/research-and-development-funding/`

| Field | Encoded value | Source text (2026-09-08) |
|---|---|---|
| `type` / `geography` | `national` · `["FI"]` | Business Finland service for Finnish companies |
| `amount` | **omitted** | no amount frame published on the service page |
| `fundingRate` | **omitted** | matrix: SME 50 % (60 % if entirely industrial research); midcap 40 % (50 %) |
| `applicationWindow` | **omitted entirely** → engine reports rolling | «Continuous call» |
| `eligibility` | one **soft** `derived.revenueOrBalance lte 300 000 000 EUR`; **no** employee rule | «SME (less than 250 employees, a turnover of up to EUR 50 million or a balance sheet total of no more than EUR 43 million) or a midcap company (group-level turnover of up to EUR 300 million)» — midcaps may exceed 250 employees, so an employee hard gate would be wrong |
| `watchFor` | grant = research only, loan = development/piloting (≤ 50 %, 70 % justified, 30 % advance, base rate −3 pp min 1 %, 7/10 yrs, may be partially waived); competitive and discretionary; incentive requirement; My Business Finland + advisor meeting; page last updated 20.11.2024 | direct quotes on the page |

**Q4 — Eurostars note on the existing row** · source:
`https://innovationsfonden.dk/en/p/international-collaborations/preannouncement-eurostars-3`

| Change | Value |
|---|---|
| `watchFor` (sv/en) | + one sentence: max EUR 300 000 per Danish partner, min EUR 50 000, max EUR 500 000 for all Danish partners per project, projects without a participating Danish SME are not eligible for IFD funding; Call 11 closed 10 Sep 2026 so the cap applies to the next call (expected spring 2027) |
| `sources[]` | + the IFD preannouncement URL |
| `checkedOn` | 2026-09-05 → 2026-09-08 |
| Not changed | `geography` stays `["EU"]`; no new DK row; amounts/window/rules untouched |

**Q2/Q3 (regional FI) and Q5 (DK):** honoured as deferral/fail-closed — no regional FI row and no
second DK row were created. A test asserts both absences.

**Verification:** `npm test` 141/141 + smoke (22 grants) under UTC, Europe/Stockholm and
Pacific/Auckland.

- **Outcome:** Human approved the **recommended default in full** after the prepared encoding was
  presented for review: **Q1 = yes** (encode `no-ipn-industri-og-tjenester-2026` and
  `fi-bf-rd-smf-2026`); **Q2 = defer** regional FI to a dedicated region-scoped task;
  **Q3 = yes** (canonical English region tokens where established, documented in DATA-MODEL,
  strict `eq` per the T-019 pattern, one row per region × track) — to be applied if/when regional
  FI is encoded; **Q4 = yes** (Eurostars IFD Danish-cap sentence + IFD source on the existing row,
  no new row); **Q5 = yes** (DK fail-closed, no second DK row; advisory check and defence
  collaboration remain on the watchlist). The T-036 rows and their facts were approved as encoded
  and merged to `main` in PR #11.

---

---

## HD-017 — Target host for the public deployment (T-032/T-014 planning)

- **Gates:** the deployment half of T-032/T-032b and public-hosting work (T-052). At the time,
  it did not settle HD-014's storage/integration questions; HD-014 was separately resolved on
  2026-10-10 in favor of the standalone sidecar (see HD-014 below).
- **Evidence:** Human answer 2026-09-18, verbatim: *"Target host är: grants.salesos.se"*.
  Until that answer the repository recorded the host as undefined
  (`docs/status/production-optimization-backlog.md`, `TASKS.md` queue, `INFRA-TARGET-HOST-VERIFY-001`).
- **Question:** Which host serves the console in production?
- **Status:** DECIDED (2026-09-18, Human) — the target host is **`grants.salesos.se`**.
- **Outcome:** The service is reached by a public hostname; TLS is terminated in front of this
  process; `INFRA`-side work (DNS record, certificate, reverse proxy, firewall) is
  agent-infra's lane and was **not** verified here — this environment cannot reach `salesos.se`.
  Code-side consequences were implemented and verified in T-052
  (`docs/integration/T-052.md`): response policy on every route, `SALESOS_GRANTS_PUBLIC_HOST`/
  `_PUBLIC_ORIGIN`, HSTS when the origin is https, and a defensive request parse — plus the
  measured fix for a remote-triggerable crash on a malformed `Host` header that the public
  hostname would otherwise have exposed. Deployment steps and the verification checklist live in
  `docs/deployment/public-host-grants-salesos-se.v1.md`.
- **Still external:** which proxy product/host and the agent-infra verification
  `INFRA-TARGET-HOST-VERIFY-001` itself (DNS, certificate, reverse proxy, firewall, backups and
  monitoring). HD-014's persistence/integration and live-dispatch questions were subsequently
  resolved by the 2026-10-10 standalone decision; no CRM writes or real sends are authorized.

---
## HD-016 — Policy for expired catalog rows and catalog-freshness gating (T-039)

- **Gates:** any change to `data/grants/**` for an expired row, and whether
  catalog freshness becomes a CI gate. T-038/T-039 already removed the
  *customer-facing* risk; this is the data-hygiene half.
- **Evidence (measured 2026-09-11 by `node lib/cli.js freshness`, 22 rows):**

| Rad | Fönster | `recurring` | Läge 2026-09-11 |
|---|---|---|---|
| `vinnova-test-demo-smf-2026` | stängde 2026-09-08 | `false` | **DEAD** — kan inte öppnas igen utan ny källdata |
| `eurostars` | stängde 2026-09-10 | `true` | stängd omgång; IFD-noten pekar på nästa call våren 2027 |
| `interreg-oks` | stänger 2026-09-11 | `true` | sista dagen |
| övriga 19 rader | löpande/öppna | — | `checkedOn` 2026-09-04…09-08 (3–7 dagar) → inga stale-rader ännu |

- **Varför det inte redan är åtgärdat:** `AGENTS.md` §3.4 förbjuder agenter att
  ändra grant-fakta (belopp, datum, regler) utan primärkälla + Human-granskning.
  Att ta bort eller uppdatera en rad är ett grant-faktabeslut, inte en buggfix.
- **Questions:**
  1. Politik för en **DEAD**-rad (stängt fönster, `recurring: false`): (a) behåll
     raden med den ärliga ”stängt”-texten tills en ny utlysning är verifierad,
     (b) ta bort raden, (c) flytta den till watchlist-dokumentation,
     (d) uppdatera till nästa upplaga när primärkällan publicerat den?
  2. Återkommande rader med stängt fönster (Eurostars, Interreg ÖKS): behåll och
     uppdatera fönstret när nästa omgång publiceras (källverifierat)?
  3. Ska freshness-rapporten bli ett **CI-gate** (jobb som failar på DEAD-rader
     eller `checkedOn` > tröskel) eller förbli informativ rapport/artefakt?
  4. Tröskel och ägarskap: 90 dagar som standard, och vem gör om-verifieringen?
- **Recommended default:** 1 = (a) behåll — aldrig radera eller diktgrant-fakta
  utan källa; 2 = ja, uppdatera när ny omgång är källdaterad; 3 = informativt
  CI-jobb först (rapport som artefakt), hårt gate först när kadensen fungerar;
  4 = 90 dagar, Human är faktagrind per rad.
- **Status:** DECIDED (2026-09-11, Human via Arena ask_user)
- **Outcome:** Recommended default approved in full.
  1. **Behåll** utgångna rader med den ärliga ”stängt”-texten. Ingen rad raderas
     och inget fönster hittas på; T-038 gör att raden aldrig presenteras som sökbar.
  2. **Ja** — uppdatera återkommande rader (Eurostars, Interreg ÖKS) när nästa
     omgång är publicerad och källdaterad. Varje ändring är fortfarande ett
     grant-faktabeslut som kräver primärkälla + Human ✔ per rad (AGENTS.md §3.4).
  3. **Informativt** — freshness-rapporten körs vid behov (CLI/API/konsol) och
     blir inget CI-gate. Motivering: Actions är trasigt (BL-014) och ett hårt
     gate skulle i praktiken inte köras, och skulle kunna blocka merges på
     innehållsdrift under en pågående granskning.
  4. **90 dagar** som standardtröskel; Human är faktagrind per rad.
- **Consequence:** T-040/T-038 står kvar som de är; `data/grants/**` är oförändrat i
  denna session. Nästa steg på raderna sker först när Human har källtittat på
  respektive bidragsgivares sidor.

## Decided

| ID | Date | Outcome (short) |
|---|---|---|
| HD-000 | 2026-09-05 | Governance accepted as-is |
| HD-003 | 2026-09-05 | Node `>= 20.11`, `.nvmrc` 22, CI `{20, 22}` |
| HD-001 | 2026-09-05 | Redact from package + synthetic fixture; real profile git-ignored |
| HD-004 | 2026-09-05 | Branch protection on `main` after T-004 (PR + approval + `ci` check) |
| HD-009 | 2026-09-05 | Rewrite tooling retired; branch rebased onto `75ea1c2`; HD-003 kept |
| HD-010 | 2026-09-05 | Pusher = Human's other agent tool (to be re-routed); revert via PR #1 (Human merges); `.vscode` kept; protection on `main` **now** (supersedes HD-004 timing) |
| HD-005 | 2026-09-05 / 2026-09-07 | Rows 1–5 ✔; row 6: no Göteborg exclusion encoded (absent from 2026 VGR pages); notice in catalog |
| HD-002 | 2026-09-06 | Git dependency + `prepare`; keep `web/`/`docs` out of npm package for now |
| HD-006 | 2026-09-06 | Delete `scripts/publish-github.sh` |
| HD-007 | 2026-09-06 | Internal sidecar API: 400/401/413, optional key, CORS env, loopback default |
| HD-008 | 2026-09-06 | Standalone API/console/CLI for now; SalesOS host code/CRM contract still unknown |
| HD-014 | 2026-10-10 | Restricted standalone sidecar; shared operator key + persistent local volume; no CRM writes, per-user auth or live dispatch |
| HD-012 | 2026-09-07 | Nordic catalog full-model path: keep `2026.json`, add country files later, no note-only/FX shortcuts, no EU duplicates, first shortlist DK/NO/FI after model prereqs |
| HD-017 | 2026-09-18 | Target host = `grants.salesos.se`, TLS terminates in front; T-052 implemented code-side controls. DNS/cert/proxy/infra verification remains external. HD-014 was separately resolved as standalone on 2026-10-10. |
| HD-015 | 2026-09-08 | Second Nordic batch approved: NO IPN + FI Business Finland R&D encoded; regional FI deferred (English region tokens when done); Eurostars IFD Danish-cap note on existing row; DK fail-closed |
| HD-013 | 2026-09-07 | Catalog expansion default approved: implement Vinnova Test/demo SMF 2026 + Energimyndigheten CETPartnership 2026 only |
