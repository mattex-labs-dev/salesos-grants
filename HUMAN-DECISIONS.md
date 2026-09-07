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
- **Status:** DECIDED (2026-09-06, Human via Arena session — "godkänn allt")
- **Outcome:** Approved: SalesOS consumes the module via git dependency (`npm i github:GuyverX2/salesos-grants`); `prepare` builds `lib/` on install (already on `main` via PR #3/T-003, verified by git-install into a scratch project). Packaging sub-question (from BL-013): `web/` (≈2.9 MB console assets) stays OUT of the npm package — `files[]` unchanged (`lib`, `data/grants`, README, LICENSE); the console remains repo/runtime-only. Revisit on a private registry.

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
- **Status:** DECIDED (rows 1–5 2026-09-05; row 6 2026-09-07, Human: encode 2026 pages, revisit later)
- **Outcome (rows 1–5, confirmed):**
  1. ✔ Innovativa Startups: opening **2026-10-12**, label ≤ 10 anställda, add ≤ 10-years company-age rule.
  2. ✔ Interreg ÖKS: partner from **another** programme country (SE/DK/NO ∖ applicant), hard; `fundingRate` 0.6 for SE (+ note 50 % NO).
  3. ✔ Eurostars: consortium encoding per 3a; window 2026-07-09 → 2026-09-10.
  4. ✔ Horizon Europe: 3-country rule (consortiumSize ≥ 3 ∧ ≥ 2 partner countries in EU ∪ HE-associated besides applicant).
  5. ✔ EIC Accelerator: cut-off 2026-11-04 as window; equity 1–10 M€; TRL rule 5 → 6 is the Human's call in T-007's PR.
- **Outcome (row 6):** _(pending)_ — **action for the Human:** e-mail `foretagsfinansiering@vgregion.se` asking whether the Göteborg-area exclusion (Göteborg, Partille, Mölndal, Kungälv, Lerum, Härryda, Stenungsund, Öckerö) still applies to VGR's checks in 2026. Until answered, T-007 performs the D-11 split but encodes **no** geographic exclusion.
- **Gating consequence:** T-006 is no longer gated by facts (rows 1–5 gave it everything it needs; its binding spec is in TASKS.md). T-007 is gated only on Q6, and only for the exclusion encoding sub-item.

## HD-006 — `scripts/publish-github.sh`

- **Gates:** BL-007 → T-009 · **Finding:** B-3
- **Question:** Delete the script (its job is done; it hard-codes `/home/user/...` paths and pushes with a PAT), or keep a rewritten token-free version?
- **Recommended default:** delete; document "how to publish" in README only when HD-002 is decided.
- **Status:** DECIDED (2026-09-06, Human via Arena session — "godkänn allt")
- **Outcome:** Approved: script deleted (`git rm scripts/publish-github.sh`, T-009). README contains no publish flow (verified 2026-09-06 — nothing to document beyond the HD-002 git-dependency line already in README); AGENTS.md rule 6 updated to past tense.

## HD-007 — Deployment & API exposure model

- **Gates:** BL-008 → T-010 · **Findings:** R-6, D-4
- **Question:** Will the HTTP API ever be reachable from outside a trusted network (browser → API directly), or always in-process / behind SalesOS's own backend? Determines CORS default, whether an API key is mandatory, and the priority of T-010.
- **Recommended default:** treat as internal sidecar: CORS restricted to a configured origin, optional API key, 1 MB body limit, 400/413 error codes. Priority medium until a host exists.
- **Status:** DECIDED (2026-09-06, Human via Arena session — "godkänn allt")
- **Outcome:** Approved as internal sidecar (implemented in T-010): malformed JSON → 400; non-object/incomplete `company` → 400; unknown `lang` → 400 on `/v1/*` (console root keeps sv fallback, documented); body limit 1 MiB default via `SALESOS_GRANTS_MAX_BODY_BYTES` → 413; CORS origin via `SALESOS_GRANTS_CORS_ORIGIN` (default `*` unchanged for standalone/dev — production must set it); optional shared secret via `SALESOS_GRANTS_API_KEY` (header `x-api-key`, enforced on `/v1/*`, `/` + `/health` exempt); default bind `127.0.0.1` (`--host` flag / `SALESOS_GRANTS_HOST` to override). The deploy script is NOT re-landed (production deployment stays Human-only).

## HD-008 — Where is SalesOS (the host)?

- **Gates:** priority of T-010, T-011 roadmap items; informs HD-002/HD-007
- **Evidence:** `scripts/publish-github.sh` expects `GuyverX2/salesos`; it does not exist on GitHub, and no `/home/user/salesos` checkout exists.
- **Question:** Does a SalesOS host codebase exist elsewhere (another org, local only, not yet started)? Is this module still intended to be embedded in it, or is standalone API/CLI the product for now?
- **Recommended default:** assume standalone for the next 5 tasks; do not build host-integration code until a host exists.
- **Status:** DECIDED (2026-09-06, Human via Arena session — "godkänn allt")
- **Outcome:** Approved: standalone API/console/CLI is the product for now; no host-integration code until the host codebase location and a CRM contract (schema, payload example, contract test) exist. New evidence 2026-09-06: the SalesOS host runs on a Hetzner VPS (login incident discussed + resolved same day) — but where its code lives (VPS-only, separate repo, other org) is still unknown. The plugin surface (`src/index.ts`) is kept stable. Follow-up: once the host code location is known, define the CRM contract as a new `T-` task.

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
- **Gating consequence:** HD-012 är nu stängd. Själva kodningen flyttas vidare till **T-021** (modellförkrav först, därefter återupptas T-020 WP6 med första nordiska rader).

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
| HD-005 | 2026-09-05 / 2026-09-07 | Rows 1–5 ✔; row 6: **no Göteborg exclusion encoded** (absent from 2026 pages); notice in catalog; revisit later |
| HD-002 | 2026-09-06 | Git dependency + `prepare`; `web/` stays out of npm package |
| HD-006 | 2026-09-06 | `scripts/publish-github.sh` deleted |
| HD-007 | 2026-09-06 | Internal sidecar model for API hardening |
| HD-008 | 2026-09-06 | Standalone product for now; no host integration yet |
| HD-011 | 2026-09-06 | PR #2 adopted by Human merge; follow-on risks tracked in tasks/blockers |
| HD-012 | 2026-09-07 | Keep `2026.json`, no EU duplication, and wait for full model before first Nordic rows |
