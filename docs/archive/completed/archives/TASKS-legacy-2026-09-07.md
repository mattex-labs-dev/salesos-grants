# TASKS.md — single task registry for `salesos-grants`

> **Status:** HISTORICAL / DONE — pre-reset task register. Never use it for task selection; the registry is `TASKS.md`.
> **Reviewed:** 2026-09-11

States: `BLOCKED` → `READY` → `IN_PROGRESS` → `REVIEW` → `DONE` (or `DROPPED`).
Only OpenClaw (or the Human) changes state. Only Arena edits definitions/acceptance criteria.
Owners append dated progress notes under their task. Finding IDs refer to
`docs/ai-development/audits/2026-09-05-arena-audit-01.md`.

Do not start a task whose `depends_on` list contains anything not `DONE`, or whose
`blocked_by` list contains an open `BL-`/`HD-` item.

---

## Board

| ID | Title | State | Owner | Review | Depends on | Blocked by |
|---|---|---|---|---|---|---|
| T-001 | Governance bootstrap | DONE | Arena | Human | — | — |
| T-002 | Deterministic, timezone-safe deadlines + test harness | DONE | Arena (impl. on explicit Human direction; PR #3 merged) | Human merge review | T-001 ✅ | — |
| T-003 | Node version policy + `prepare` script | DONE | Arena (impl. on explicit Human direction; PR #3 merged) | Human merge review | T-001 ✅ | — (HD-002 decided; git dependency + tight package) |
| T-004 | Amend CI workflow (Node `{20,22}` × TZ matrix, run on all branches) | DONE | Arena (impl. on explicit Human direction; PR #3 merged) | Human merge review | T-002 ✅, T-003 ✅ | HD-004 required checks pending after BL-014 |
| T-005 | Catalog validator = `Grant` type = README | DONE | Arena (impl. on explicit Human direction; PR #3 merged) | Human merge review | T-002 ✅ | — |
| T-006 | Engine correctness: boolean rules, geography, set-membership op, bilingual recommendation | DONE | Arena (PR #3 merged) | Human merge review | T-005 ✅ | — (HD-005 rows 1–5 ✔; row 6 n/a here) |
| T-007 | Catalog data correction (deadlines as windows, label/op alignment) | DONE | Arena (PR #3 merged; Q6 notice updated via PR #6) | Human merge review | T-005 ✅ | — (HD-005 Q6 resolved: no Göteborg exclusion encoded) |
| T-008 | Customer data & PII handling | DONE | Arena (impl. on explicit Human direction; PR #3 merged) | Human merge review | — | — |
| T-009 | Remove/replace `scripts/publish-github.sh` | DONE | Arena (PR #6 merged) | Human merge review | — | — |
| T-010 | API hardening (input validation, body limit, error codes, CORS policy, **`--host` flag + `127.0.0.1` default for the sidecar unit**) | DONE | Arena (PR #6 merged) | Human merge review | T-005 ✅ | — |
| T-011 | Docs alignment (README, DATA-MODEL, ARCHITECTURE) | DONE | Arena (PR #3 merged) | Human merge review | T-005 ✅, T-006 ✅ | D-3/D-6 stängda; roadmap → T-014…T-019 |
| T-012 | Dead-code cleanup | DONE | Arena (PR #3 merged) | Human merge review | T-006 ✅ | fyra poster borttagna, exportsurface orörd, svit grön |
| T-013 | Revert `32acea7` (deploy script with false localhost claim) via PR | DONE | Arena | Human | — | HD-010 — PR #1 merged by Human 2026-09-05 04:03 UTC |
| T-014 | Persistence: applications + status per company (channel to SalesOS data) | BLOCKED | — | Arena | — | Former roadmap bullet (T-011) |
| T-015 | Reminder/webhook when `daysToClose` crosses a threshold | DONE | Arena (local retry via PR #6) | Human merge review | — | — (future SalesOS-host channel belongs to T-014/host contract) |
| T-016 | More countries/languages (`LocalizedText` beyond sv/en) | BLOCKED | — | Arena | — | Former roadmap bullet (T-011) |
| T-017 | AI autofill of `CompanyProfile` from registry data (Bolagsverket/UC) | BLOCKED | — | Arena | — | Former roadmap bullet (T-011) |
| T-018 | Calibrate scoring weights against outcomes (granted/rejected) | BLOCKED | — | Arena | — | Former roadmap bullet (T-011) |
| T-019 | Engine: region conditions — scalar-string op / region matching (D-12) | DONE | Arena (PR #6 merged; PR #4 had earlier duplicate implementation) | Human merge review | T-006 ✅ | — (HD-005 Q6 resolved: no Göteborg exclusion encoded) |
| T-020 | D11 nordic catalog investigation (DK/NO/FI) — plan + Danish source sheet, no catalog encoding | DONE | Arena (PR #5 merged by Human 2026-09-06) | Human merge review | T-005 ✅, T-007 ✅ | — (HD-012 gates future encoding only) |
| T-021 | Catalog expansion: September 2026 sourced opportunities | REVIEW | Arena (impl. after HD-013 default approval) | Human merge review | T-005 ✅, T-006 ✅ | — (PR #4 updated) |

Owners in parentheses are *recommended*, not yet claimed.

**Post-merge closure (2026-09-06, OpenClaw):** PR #3 merge verified on `main` at `0278e33`; T-002/T-003/T-004/T-005/T-006/T-007/T-008/T-011/T-012 are therefore DONE. Local verification on this branch: `npm ci --silent && npm test` → node-test 50/50 pass + legacy smoke green.

---

## T-001 — Governance bootstrap

- **Owner:** Arena · **State:** DONE · **Review:** Human (HD-000 accepted 2026-09-05)
- **Why:** No `AGENTS.md`/`TASKS.md`/`BLOCKERS.md`/`HUMAN-DECISIONS.md`/`docs/STATUS.md`/workflow doc existed in any ref; OpenClaw had nothing to route (audit §8).
- **Scope:** create the seven governance files + the audit record. **No code, tests or data changes.**
- **Files:** `AGENTS.md`, `TASKS.md`, `BLOCKERS.md`, `HUMAN-DECISIONS.md`, `docs/STATUS.md`, `docs/ai-development/MULTI_AGENT_WORKFLOW.md`, `.cursor/EXECUTION_STATUS.md`, `docs/ai-development/audits/2026-09-05-arena-audit-01.md`
- **Acceptance criteria:**
  - [x] All seven files exist and are tracked.
  - [x] Every task has ID, state, owner slot, review requirement, dependencies, files, acceptance criteria.
  - [x] Every blocking decision from the audit is an `HD-` entry with status `OPEN` and a recommended default.
  - [x] Audit record committed verbatim with reproducible probes.
  - [x] Human acknowledges (`HD-000`) and answers at least HD-001, HD-003, HD-004 so T-002/T-003 can move to `READY`. (all four DECIDED 2026-09-05)
- **Notes:**
  - 2026-09-05 Arena: files created on `arena/01a06e74-salesos-grants`; no tracked file outside this list touched. Commit `4ca4d10`.
  - 2026-09-05 Arena: HD-000/001/003/004 decided by Human → T-002, T-003, T-008 flipped to READY; BL-001/004/006 closed.
  - 2026-09-05 Arena: push rejected → discovered `main` rewritten to root commit `75ea1c2` (BL-010/HD-009). T-003 re-blocked; T-004 redefined as *amend*. T-002 and T-008 remain READY (their files are unaffected by the rewrite; they will be rebased trivially).
  - 2026-09-05 Arena: HD-009 decided (retired / rebase / keep HD-003). Branch rebased onto `75ea1c2` — governance commits now `58a3523`, `e1302e5`, `b18d8e1` + this one. T-003 back to READY. **T-001 closed for good.**
  - 2026-09-05 Arena: BL-011/HD-010 opened — two more direct pushes to `main` by `agent@arena.local` (not this agent). T-013 (revert) prepared. Merges frozen until HD-010.

## T-002 — Deterministic, timezone-safe deadlines + test harness

- **Owner:** Arena (impl. on explicit Human direction; PR #3 merged 2026-09-06) · **State:** DONE · **Review:** Human merge review
- **Why:** R-10 / P-7: `TZ=Pacific/Auckland node test/smoke.test.mjs` fails (`daysToClose` 7 vs 8) because `closes` is parsed as local `T23:59:59` while `opens` and `now` are UTC. Customers on differently-configured servers see different day counts. Also R-9 (non-injectable `new Date()` in `generateDraft`).
- **Depends on:** T-001 ✅ · **Blocked by:** — (HD-003 decided: Node ≥ 20.11, `node:test` allowed)
- **Files:** `src/engine/deadlines.ts`, `src/application/draft.ts` (add optional `now` param, default `new Date()`), `test/**`, `package.json` (`test` script)
- **Acceptance criteria:**
  - [x] `applicationWindow.opens/closes` interpreted as **calendar dates in `Europe/Stockholm`** (the funding bodies' timezone) — decision chosen and recorded in `docs/DATA-MODEL.md` ("Datumsemantik för `applicationWindow`"); `src/engine/deadlines.ts` resolves via `Intl`-offset lookup and never reads the process `TZ`.
  - [x] `for tz in UTC Europe/Stockholm Pacific/Auckland Etc/GMT-14 Etc/GMT+12; do TZ=$tz npm test; done` → **all 5 exit 0, 26/26 tests pass** (evidence: this session, `test/*.test.mjs`).
  - [x] `generateDraft(company, grant, lang, now = new Date())` — 4th optional param; CLI/API callers unchanged; byte-identical for fixed `now` (evidence: pre-change draft bytes == post-change draft, same date; determinism also asserted in `test/draft.test.mjs`).
  - [x] `test/smoke.test.mjs` split into `test/{catalog,match,deadlines,draft,api}.test.mjs` run by `node --test`; assertions are independent `test()` cases (one failure no longer aborts the file).
  - [x] No coverage loss: every prior assertion carried over (unknown→needs-review, FoU follow-up, sorting, bigCo hard/soft fails, EN recommendation, urgency branches, draft titles/contents, API endpoints) — two deliberate, commented changes: the `affarsutvecklingscheckar` bigCo assertion (dropped; D-11 split pending, per T-008 must-not #2) and the `daysToClose > 100`/`windowOpen` pair for Innovativa Startups (todo, see next bullet). R-10 has an explicit regression test (`R-10: daysToClose …`, green under Auckland now).
  - [x] No behaviour change other than TZ-independence: **P-5 ranking byte-identical** before/after under `TZ=UTC` (probe: Formkök via git-ignored private profile, 10 eligible / 3 needs-review — matches unchanged).
  - [x] D-8 not locked in: `vinnova-innovativa-startups-2026` windowOpen assertion ported as **`test(..., { todo: 'D-8: …' })`** in `test/deadlines.test.mjs` with the correct future expectation (`windowOpen === false`) documented; no wrong fact asserted.
- **Notes:**
  - 2026-09-05 Arena: **implemented on explicit Human direction** (same session pattern as T-008; no OpenCode here). Arena self-review impossible → Human merge review substitutes (PR #3). Baseline re-confirmed before starting: red only at BL-002/P-7 under Auckland; after: green under all five TZs.
  - 2026-09-05 Arena: builds on T-008's `example-sme.json` (same PR), per the handoff routing. Closes **BL-002** (TZ suite green; owner=T-002, resolved by its own completion — recorded in BLOCKERS.md).

## T-003 — Node version policy + `prepare` script

- **Owner:** Arena (impl. on explicit Human direction; PR #3 merged 2026-09-06) · **State:** DONE (HD-009 confirmed HD-003: Node `>= 20.11`)
- **Why:** B-1 (`engines >=18` vs `import.meta.dirname` needs 20.11), B-2 (`main: lib/index.js` git-ignored, no `prepare`).
- **Note (post-rebase):** `main` @ `75ea1c2` already replaced `import.meta.dirname` with `fileURLToPath`, so the *test* no longer forces ≥ 20.11 — the policy is now purely HD-003/HD-009 (Node 18 EOL). Do not re-introduce `import.meta.dirname`; just set `engines`, `.nvmrc`, README.
- **Depends on:** T-001 ✅ · **Blocked by:** HD-002 for the `prepare`/`publishConfig` sub-item only; the `engines`/`.nvmrc`/README items are unblocked (HD-003: `>= 20.11`, `.nvmrc` = `22`). Recommended default for the sub-item (add `prepare`) is harmless — implement it unless HD-002 says otherwise before the PR.
- **Files:** `package.json`, `.nvmrc`, `test/**` (if `import.meta.dirname` is replaced), `README.md`
- **Acceptance criteria:**
  - [x] `engines.node` = `>= 20.11` (matches HD-003/HD-009 policy; the post-rebase code works on 18 but 18 is EOL — the policy, not code, is the requirement); `.nvmrc` = `22` (same major class as CI matrix `22`); `package-lock.json` root entry synced (`"node": ">= 20.11"`).
  - [x] HD-002 sub-item: `"prepare": "npm run build"` added (the pre-authorized recommended default). **Git-install verified** — evidence command in Notes: scratch install of the branch tip yields `require('@salesos/grants')` working, `lib/` built by `prepare`.
  - [x] README "Kom igång" states the supported Node range (≥ 20.11, rec. 22 LTS) and that `prepare` builds `lib/` on git-install.
- **Notes:**
  - 2026-09-05 Arena: implemented on explicit Human direction (same single-session pattern as T-008/T-002). **Verification:** (`a`) offline mechanism proof — `npm i 'git+file:///home/user/salesos-grants#<pre-push tip>'` in a scratch project → `prepare` runs, `lib/` built, `require('@salesos/grants').loadGrants().length` → `13`; (`b`) real GitHub install — `npm i 'github:GuyverX2/salesos-grants#arena/01a071b9-salesos-grants'` in a scratch project → `require` OK, 13 grants, `matchGrants`/`generateDraft` exported. Note: `github:`-shorthand downloads a codeload tarball — in THIS sandbox it needs `NODE_EXTRA_CA_CERTS=/usr/local/share/ca-certificates/e2b-ca.crt` (proxy CA); without it npm fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` — environmental, not a repo defect. `npm ci` from scratch runs `prepare` → build → suite green (26 pass, `todo 1` = D-8 by design).
  - HD-002 (the wider distribution-model question) stays OPEN for the Human; only its `prepare` sub-item is resolved by the default.

## T-004 — Amend CI workflow

- **Owner:** Arena (impl. on explicit Human direction; PR #3 merged 2026-09-06) · **State:** DONE (started despite `depends_on` being REVIEW-not-DONE: (a) Human directive, (b) deps' content complete on the branch, (c) the existing CI was actively failing PR #3 on the deleted smoke script, so amending it was required to give the Human a mergeable signal)
- **Why:** Audit found no CI at `7141a6e`; the rewritten `main` (`75ea1c2`, see HD-009) added `.github/workflows/ci.yml` with matrix Node `[18, 20]`, triggers `push: [main]` / `pull_request: [main]`, steps `npm ci` / `npm run build` / `node test/smoke.test.mjs`, **no TZ matrix** → it is green while BL-002 (TZ failure) is still real. Task is now *amend*, not *create*.
- **Depends on:** T-002, T-003 · **Blocked by:** — (HD-004 decided: Human enables protection *after* this lands; HD-009 closed)
- **Files:** `.github/workflows/ci.yml`
- **Acceptance criteria:**
  - [x] Workflow runs on `push` to **any** branch and `pull_request` to `main`. Evidence: push-triggered run `33972942792` exists for the task branch.
  - [x] Matrix: Node `{20, 22}` × `TZ {UTC, Europe/Stockholm, Pacific/Auckland}` via `env: TZ: ${{ matrix.tz }}`, `fail-fast: false`; steps `npm ci`, `npm run build`, `npm test`.
  - [x] CLI smoke: `node lib/cli.js list` + `node lib/cli.js match data/companies/example-sme.json --lang sv`.
  - [x] **Green on the task branch before merge:** push run `33972942792` = 6/6 jobs success; PR-triggered run `33972944685` = 6/6 success; PR checks tab also shows GitGuardian pass. (The three failures just before were the *old* workflow referencing `test/smoke.test.mjs`, deleted by T-002 — this amendment is what restores a true signal.)
  - [ ] Human marks the `build-test` job as required on `main` (HD-004) — **pending; post-merge Human action**.

## T-005 — Catalog validator = `Grant` type = README

- **Owner:** Arena (impl. on explicit Human direction; PR #3 merged 2026-09-06) · **State:** DONE (same logged dep-exception as T-004: Human directive + T-002's content complete on the branch) · **Review:** Human merge review
- **Why:** B-4 / D-3 / P-6: README says `sources` is required and "validation on load"; `validateGrant` checks five fields and accepts `op: 'bogus-op'`.
- **Depends on:** T-002 (test harness)
- **Files:** `src/catalog.ts`, `src/types.ts` (`RULE_OPS` const added here, as the task allows), `test/catalog.test.mjs`, `test/fixtures/invalid/*.json` (11 fixtures), `docs/DATA-MODEL.md`, `README.md`. **Also:** `src/engine/match.ts` — outside the original list, **only** a type-narrowing compile fix forced by `value: number | boolean` (runtime identical, evidenced below); logged per workflow §6.
- **Acceptance criteria:**
  - [x] Validator enforces every non-optional field of `Grant` (`id, provider, name{sv,en}, summary{sv,en}, type ∈ GrantType, geography[], eligibility[], bestFor, watchFor, fitTags[], phase ∈ {1,2,3}, url, sources[] (≥1), checkedOn (ISO date)`) — see `validateGrant` in `src/catalog.ts` + fixtures.
  - [x] Each rule validated: `id` unique within grant (fx-dup-rule-id), `field` non-empty, `op ∈ RuleOp` (fx-bad-op-bogus), `severity ∈ {hard, soft}`, `label{sv,en}` (fx-label-no-en), op-specific requirements (`between`→`min`+`max`: fx-between-no-max; `eq`→`value`: fx-eq-no-value; `countIn`→`values`+`min`: fx-countin-no-min).
  - [x] Duplicate grant `id` across files rejected at `loadGrants()` — tmp-dir test with two files sharing an id.
  - [x] **11** negative fixtures (≥ 8), each error names grant id + field, e.g. `Invalid grant entry (fx-bad-op-bogus in fx-bad-op-bogus.json): eligibility[0] (fs-employees): op must be one of lte|gte|lt|gt|eq|between|exists|countIn|includesAny, got "bogus-op"`.
  - [x] All 13 existing grants load unchanged: `loadGrants().length === 13` asserted + every entry passes the new validator (test: "T-005 AC: all 13 … validate unchanged"). Engine behavior unchanged: Formkök P-5 ranking **identical** to `origin/main@51596ad` under TZ=UTC (re-probed from a clean worktree).
  - [x] README ("Lägg till ett nytt bidrag") and `docs/DATA-MODEL.md` ("Validatorkontrakt") list exactly the enforced contract, the full op list, and the `exists` = presence-only caveat (D-6).
  - [x] Validator accepts the T-006 ops by the pre-agreed names: `RULE_OPS` exported from `types.ts` incl. `countIn`/`includesAny`; `values` accepts ISO codes or set names; `EligibilityRule.value: number | boolean`; dedicated green test ("validator accepts the T-006 ops").
- **Notes:**
  - 2026-09-05 Arena: full TZ loop re-run after the change — 42/42 green under UTC, Europe/Stockholm, Pacific/Auckland, Etc/GMT-14, Etc/GMT+12 (`todo 1` = D-8). T-006 is now unblocked except for its Arena-review requirement: the binding spec + corrected probes are above, the validator accepts the new ops, and T-006 may now be claimed (Codex) once PR #3 merges.

## T-006 — Engine correctness

- **Owner:** Arena · **State:** DONE (PR #3 merged 2026-09-06) · **Review:** Human merge review
- **Why:** R-1, R-2, R-3, R-5 produce wrong eligibility statements to customers. Touches rule DSL semantics, data re-encoding and status logic at once — escalation-tier.
- **Depends on:** T-005 ✔ · **Blocked by:** — (HD-005 **rows 1–5 confirmed by Human 2026-09-05** — the rule semantics referred to here; row 6 concerns VGR and does not gate T-006). Implementerad på toppen av omergade PR #3 enligt sittande undantagsmönster (Human-direktiv "fortsätt"; depningens innehåll komplett på branchen — loggat här som tidigare vid T-004/T-005).
- **Files:** `src/engine/match.ts`, `src/types.ts`, `data/grants/2026.json` (rule re-encoding only — no new facts), `docs/DATA-MODEL.md`, `docs/ARCHITECTURE.md`, `test/match.test.mjs`
- **Acceptance criteria:**
  - [x] **R-1:** `eq` supports booleans (`value: true|false`); `EligibilityRule.value` typed `number | boolean` (T-005); `is-no-profit` re-encoded as `{ op: 'eq', value: false }`. Test P-1 green: `distributedProfits: true` → rule `fail` → status `conditional`; `false` → `pass`; `undefined` → `unknown`; **no coercion** — `distributedProfits: 0` → `unknown` too.
  - [x] **R-2:** implicit geography rule (id `geography`, severity hard) synthesised per grant via `coversCountry(grant.geography, company.country)` with named-set expansion from `src/engine/geo.ts` (single source, source+fetch-date comments per set). Missing `company.country` → `unknown` → `needs-review`, never a fail. Test P-2 green: DK company → all **seven** SE-only grants `ineligible` with geo-`fail` flagged; `eurostars` (+`interreg-oks`) geo `pass`; country-less company → geo `unknown` everywhere, nothing `ineligible`.
  - [x] **R-3:** `countIn { values, min, excludeApplicantCountry }` + `includesAny { values }` implemented (distinct hits; non-array field → `unknown`; `[]` is an answered value → evaluates normally; `ANY` = any country token counts). Re-encoded: `oks-partners`→`countIn([INTERREG_OKS],1,excl)`, `es-consortium`→`countIn([EUROSTARS],1,excl)` (+watchFor note re the ≥1-EU/HE-entity nuance), `pg-partners`→`countIn([ANY],1,excl)`, **`he-consortium-countries` added**→`countIn([EU,HE_ASSOCIATED],2,excl)` (HD-005 row 4 fact change; `he-consortium` gte-3 unchanged). Test P-3 green incl. counter-cases (own-country partner never counts; single DK partner passes).
  - [x] **R-5:** `partsFor(lang)` builds each language in its own strings — `recommendation.sv` ≠ `.en` always. Test P-4 green (`Sök – kraven är uppfyllda.` vs `Apply – all requirements are met.`, request-lang independent).
  - [x] **R-4 (minimal):** `GrantMatch.unknownSoftRules: number` added (additive only — D-10 honoured: no field removed/renamed, status semantics unchanged, API/CLI untouched); rationale documented in `docs/ARCHITECTURE.md` ("Okänt ≠ godkänt (och R-4:s räknare)") + `docs/DATA-MODEL.md`.
  - [x] Probes P-1 … P-5 encoded as regression tests with the corrected expectations (`test/match.test.mjs`, synthetic `consortiumCo` placeholder — no real customer data, T-008 rule). Suite: **48 pass / 0 fail / 1 todo (D-8)**; 5-TZ matrix (UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney) fail=0.
  - [x] Arena review verdict recorded in the PR before Human merge — **PASS** verdict i PR #3 (T-006-sektion, 2026-09-05; push-run `33985210840` + PR-run `33985213298`: 7/7 checks gröna, mergeable CLEAN).
- **2026-09-05 Arena — REVIEW evidence:** P-5 probe re-measured post-change with the restored engagement profile: **9 eligible / 3 needs-review / 1 ineligible / 0 conditional**, with `interreg-oks` the *only* status delta vs the 51596ad audit baseline (10/3/0/0) — exactly the corrected expectation. The five pre-existing `example-sme` bindings stayed green unchanged (set design guarantees SE∈INTERREG_OKS and SE∉-partner `['SE']` never counts). Catalog: five entries re-encoded per spec §3, `checkedOn: 2026-09-05` on exactly those five; the five presence-rules (`es-smebudget`, `ac-good`, `oks-org`, `er-region`, `fou-employees`) untouched; strict validator passes all 13 entries. `EUROSTARS` = 37 länder (eurekanetwork.org Call 11, hämtad 2026-09-05) pins PL/LT/LV/SE/DK/NO; `HE_ASSOCIATED` = 23 länder (F&T Portal-listan via 2026-01-01-läget; Egypten accederade 2025, Japan signerade 2026-07-30; CA/NZ/KR/JP = pelare II endast — kommenterat i geo.ts). Missing-field → unknown, empty `[]` → answered, no coercion — all per binding spec §1. **Läsning av eget arbete (ärlig gräns):** motorn uttrycker "partner i annat land" enbart via `excludeApplicantCountry` ovan; en framtida regel som ska *medräkna* hemma-landet sätter flaggan false.

**Binding spec (Arena, 2026-09-05).** This is the normative version of the AC above; it exists because the HD-005 fact sheet was confirmed by the Human (rows 1–5, see HUMAN-DECISIONS.md). Where this spec and PR #2 (`arena/01a06ff0-…`, untriaged — BL-012) disagree, **this spec wins**; T-006 is implemented from `origin/main`, not from that branch.

1. **Rule DSL.**
   - `eq` accepts booleans: `EligibilityRule.value?: number | boolean`; comparison is strict (`===`). A *profile* field of unexpected type (e.g. `distributedProfits: 0`) → `unknown`, **no coercion** (PR #2's `asBool(0|1)` coercion is rejected).
   - New ops (names confirmed for T-005): `countIn { field, values: (IsoCode | SetName)[], min: number, excludeApplicantCountry?: boolean }` and `includesAny { field, values: (IsoCode | SetName)[] }`. `values` entries may name a set; multiple set names = union.
   - Named sets live in exactly one place (`src/engine/geo.ts`); membership lists are data and follow the data protocol (source URL + `checkedOn` recorded in `docs/DATA-MODEL.md`). `EU` = the 27 member states, `EEA` = EU ∪ {IS, LI, NO}, `INTERREG_OKS` = `{SE, DK, NO}` (all three enumerable without a fact decision). `EUROSTARS` and `HE_ASSOCIATED` are taken from the official lists with a source URL; the test-pinned members (from HD-005, confirmed): **SE, DK, NO, PL, LT, LV ∈ EUROSTARS** and **SE, DK, NO ∈ HE_ASSOCIATED**.
   - Missing field (`undefined`/`null`) → `unknown`; a present-but-empty array (`[]`) is an *answer*, evaluates normally (`countIn … min ≥ 1` → `fail`).
2. **Implicit geography rule (R-2).** Every grant gains an engine-synthesised hard rule (id `geography`), evaluated even when `eligibility` has none: `company.country` missing → `unknown` (status `needs-review`); `grant.geography` (after expanding `EU`/`EEA` via geo.ts) ∌ `country` → `fail` (status `ineligible`), with a label naming the grant's scope.
3. **Re-encoding of the catalog's eight `exists` rules** (mechanism change only — encoded meaning = the existing labels; no new facts, data protocol §4.3):
   - `oks-partners` (hard) → `countIn(partnersCountries, [INTERREG_OKS], min: 1, excludeApplicantCountry: true)` (HD-005 row 2 ✔).
   - `es-consortium` (hard) → `countIn(partnersCountries, [EUROSTARS], min: 1, excludeApplicantCountry: true)` (HD-005 row 3a ✔). Note in the entry: the "≥ 1 entity from an EU/HE-associated country" condition is satisfied as long as the *applicant* is SE (EU member); if a non-EU/HE applicant is ever matched, escalate (new HD).
   - `pg-partners` (soft) → `countIn(partnersCountries, [ANY], min: 1, excludeApplicantCountry: true)` — the label says "minst en partner i annat land".
   - `he-consortium` (hard) stays `gte consortiumSize 3`; **add** `he-consortium-countries` (hard): `countIn(partnersCountries, [EU, HE_ASSOCIATED], min: 2, excludeApplicantCountry: true)` (HD-005 row 4 ✔ — this is a decided fact change, not just a mechanism change).
   - `is-no-profit` (soft) → `{ op: 'eq', value: false }` (HD-005 row 1c ✔).
   - The five presence-rules keep `exists`, unchanged: `es-smebudget`, `ac-good`, `oks-org`, `er-region`, `fou-employees`.
4. **Corrected probe expectations P-1 … P-5** (these become `node:test` cases in `test/match.test.mjs`; they replace the audit's observed values):
   - **P-1:** `matchGrant(startups, {…, distributedProfits: true})` → `is-no-profit` `fail` → status **`conditional`**; `false` → rule `pass`; `undefined` → rule `unknown` (status unaffected by that rule).
   - **P-2:** DK company (`{country:'DK', employees:3, revenue:1e6}`) → all **seven** SE-only grants (**`vinnova-innovativa-startups-2026`, `vinnova-avancerad-digitalisering`, `vinnova-planning-grant`, `affarsutvecklingscheckar`, `eruf-regionala-projekt`, `fou-avdrag`, `almi-finansiering`**) → `ineligible` with the `geography` rule failing. `interreg-oks` (DK ∈ geography) and the EU-geography grants (DK ∈ EU) must **not** geo-fail. A company with `country` missing → geo `unknown` → `needs-review`, never a fail. An SE company → no geo effect at all.
   - **P-3:** Formkök (`country SE`, `partnersCountries [PL,LT,LV]`) → `oks-partners` **`fail`** → `interreg-oks` **`ineligible`** (severity stays hard per HD-005 row 2 ✔). `eurostars` → `es-consortium` **`pass`** → stays **`eligible`** — PL/LT/LV are Eurostars countries, i.e. the right answer now for the right reason. `horizon-europe` stays `eligible` (consortiumSize 4 ≥ 3 ∧ PL/LT/LV give countIn = 3 ≥ 2).
   - **P-4:** for a fully-passing match, `recommendation.sv` contains `t('rec.actNow','sv')`, `recommendation.en` contains `t('rec.actNow','en')`, and `sv !== en`.
   - **P-5:** Formkök ranking **after** T-006: **9 × eligible, 3 × needs-review (`vinnova-innovativa-startups-2026`, `affarsutvecklingscheckar`, `eic-accelerator`), 1 × ineligible (`interreg-oks`), 0 × conditional**. Verified delta vs the audit's observed 10/3/0/0: the *only* status change in the whole ranking is `interreg-oks` (`eligible → ineligible`); R-1 leaves Formkök untouched (`distributedProfits` is absent → unknown-soft both before and after).
5. **R-4 (minimal):** `GrantMatch.unknownSoftRules: number`; status semantics unchanged (documented why in `ARCHITECTURE.md`).

- **Notes:**
  - Op naming must be agreed with T-005 owner (validator whitelist) — **agreed by Arena 2026-09-05** (see T-005 AC): `countIn`, `includesAny`, named-set `values`, boolean `value`.
  - 2026-09-05 Arena: this spec recreates §2 of the lost session handoff (`NEXT-SESSION-BRIEF.md` in commit `8b9cc62` never reached GitHub); Formkök baseline re-measured at `51596ad` (10/3/0/0, `oks-partners` pass) and the DK probe re-run (7 SE-only grants; `interreg-oks`/`eurostars` needs-review via partner rules, not geography).

## T-007 — Catalog data correction

- **Owner:** Arena · **State:** DONE (PR #3 merged 2026-09-06; Q6-notis updated via PR #6 — Göteborg-exklusionen är medvetet **inte** kodad) · **Review:** Human merge review
- **Why:** D-1 (Eurostars call 11 in past tense, no window), D-2 (EIC/affärsutvecklingscheck deadlines only in prose), R-7 (label "< 10" vs `lte 10`).
- **Depends on:** T-005 ✔ · **Blocked by:** HD-005 **Q6 only** (VGR Göteborg-area exclusion — Human e-mails VGR; every other fact in this task was confirmed 2026-09-05 ✔). Implementerad på omergad PR #3 enligt sittande undantagsmönster (Human-direktiv "fortsätt"; T-005/T-006-innehåll komplett på branchen).
- **Files:** `data/grants/2026.json`
- **Acceptance criteria:**
  - [x] Every grant whose prose mentions a dated deadline has a matching `applicationWindow`: `eurostars` `{opens: 2026-07-09, closes: 2026-09-10}` + note (rad 3b); `eic-accelerator` `{closes: 2026-11-04}` + note listing all six 2026 cut-offs (rad 5); VGR-checkarna är löpande → `note`-lös handläggningspaus, inget fönster (korrekt per AC).
  - [x] **D-8:** `vinnova-innovativa-startups-2026` `opens` → `2026-10-12` (syns i summary + window-note, sv/en, inkl. beslut 23 mar 2027 / projektstart 1 apr 2027). T-002:s TODO-test ersatt med verkliga assertioner: `windowOpen === false` vid NOW=2026-09-04 + noten innehåller "2026-10-12 (om 38 dagar)" / "in 38 days". TODO-räknaren är nu **0**.
  - [x] **D-9:** EIC equity 1–10 M€ (summary + amount.note, sv/en, med STEP Scale-Up-uppmaning om 15 M€). **D-10:** Interreg `fundingRate` → 0.6 + not om 50 % NO (+ watchFor: ~1 M€ kvar i innovationspotten). **D-11:** `affarsutvecklingscheckar` splittad → `vgr-digitaliseringscheck` + `vgr-internationaliseringscheck` (region-scoped, rolling, katalogräkning 13 → 14 netto +1); Stockholmsfakta borttagna; **Göteborg-exklusionen är medvetet INTE kodad — HD-005 Q6 2026-09-07: den syns inte på 2026-sidan; notis i `watchFor`** (Humans mejl till foretagsfinansiering@vgregion.se avgör).
  - [x] Innovativa Startups: label → "Max 10 anställda"/"At most 10 employees"; ny hård regel `is-company-age` (`foundedYear gte 2016`) + checkedOn-förbehåll i watchFor (explicit `value: 2016` — T-006 tillförde ingen relativ-års-op, så AC:s alternativ med uttrycklig källa/förbehåll används).
  - [x] Eurostars summary-tempus korrigerat mot `checkedOn: 2026-09-05` ("öppnade 9 jul … stänger 10 sep 2026 kl 14:00; beslut 17 dec 2026").
  - [x] Labels och operatorer överensstämmer (`is-employees`: etikett ≤ 10 ↔ `lte 10`, enl. rad 1b – sekundärkällornas "färre än 10" var fel).
  - [x] `checkedOn: 2026-09-05` på varje rörd post (startups, eurostars, eic, interreg, båda VGR); `sources` ≥ 1 per post (strikta validatorn passerar 14/14).
  - [x] Inga regelsemantiker ändrade (inga nya ops — alla kodningar använder lte/gte/eq/between/countIn från T-006); inga nya bidrag utöver D-11-splitten (dokumenterad som 13 − 1 + 2 = 14).
  - [x] Arena review-verdict i PR #3 — **PASS** med två uttryckligen Human-förbehållna punkter (HD-005 Q6-exklusion, TRL 5→6) — T-007-sektion tillagd 2026-09-05; CI 7/7 gröna (push-run `33986654775` + PR-run `33986656638`), mergeable CLEAN.
- **2026-09-05 Arena — REVIEW-bevis:** svit **49 pass / 0 fail / 0 todo** × 5 TZ (UTC/Stockholm/N.Y./Tokyo/Sydney); kat.test-räkning 13→14 med kommentar; Formköks-probe (privat profil) = **11 eligible / 2 needs-review (startups, eic) / 1 ineligible (interreg-oks) / 0 conditional** — CLI visar nu kundrelevant sanning: startups "Öppnar senare 2026-10-12 (om 37 dagar)", eurostars "Ansökan är öppen – stänger 2026-09-10 (6 dagar kvar)", eic "stänger 2026-11-04 (61 dagar kvar)". P-5 uppdaterad till 11/2/1/0 (needs-review-listan sorterad), P-2:s SE-lista 7→8 id:n (DK → båda VGR-checkar ineligible via geografi), P-1:s basprofil fick `foundedYear: 2023` + åldersregeltester (unknown / pass 2023 / ineligible 2010). BINDING-femman (example-sme) orörd grön. **Ärliga gränser (loggat, ej dolt):** (a) regionvillkoret prövas maskinellt efter T-019; Göteborgsområdesexklusionen prövas inte eftersom den inte syns på 2026-sidan (HD-005 Q6); (b) `vgr-internationaliseringscheck` belopp (25–250 kkr) + 50 %-match bygger på Västsvenska handelskammaren 2024-08-29 (VGR-sidan anger inga belopp i hämtad text) — källraden pekar ut båda; (c) TRL-gränsen 5 → 6 lämnas medvetet orörd som Human-beslut (HD-005 rad 5), flaggat i postens watchFor + PR-text enligt beslutet "the Human's call in T-007's PR".
- **Nytt fynd D-12:** motorn saknar skalär strängjämförelse (`region` kan inte prövas mot ett värde; `eq` är number/boolean-strikt). Regionvillkor (VGR, Region Stockholm-motsvarigheter) kodas tills vidare i text. Kandidat för framtida motoruppgift (ej T-006/T-007-scope).

## T-008 — Customer data & PII handling

- **Owner:** Arena (impl. on explicit Human direction; PR #3 merged 2026-09-06) · **State:** DONE · **Review:** Human merge review
- **Why:** D-5: `package.json.files` ships `docs/` incl. a background document naming a private individual, an e-mail thread, customer financials and partner companies; `data/companies/formkok.example.json` is real customer data.
- **Blocked by:** — (HD-001 DECIDED: redact + synthetic fixture)
- **Files:** per HD-001 outcome — `package.json` (`files`), `docs/background/**`, `data/companies/**`, `test/**` (fixtures), `.gitignore`
- **Acceptance criteria (HD-001 outcome = "redact + synthetic fixture"):**
  - [x] `docs/background/` and real company profiles removed from the published `files` list (`package.json` → `lib`, `data/grants`, `README.md`, `LICENSE`); the background doc stays in the repo for now per HD-001. Evidence: `npm pack --dry-run` tarball contains **0** paths under `docs/` or `data/companies/`.
  - [x] Real profile moved to `data/companies/private/formkok.json` (present on disk for the engagement, **untracked**); `data/companies/private/` git-ignored (`git check-ignore -v` confirms). `SALESOS_GRANTS_DATA_DIR` still works (probe: override dir → `loadGrants()` = 13).
  - [x] Synthetic `data/companies/example-sme.json` (binding values from the spec below) replaces the Formkök profile in README CLI examples, `.vscode/launch.json` and `test/smoke.test.mjs`; no test references any real company name (unknown-`needs-review` paths now covered by an inline synthetic `minimalCo`).
  - [x] No personal names or e-mail references remain in tracked files: `git grep -i 'rawa|stolkar|maudis|husknuten|df timber|formkok'` and an e-mail-pattern scan return **nothing** outside (a) `docs/background/` (kept per HD-001 "keep for now"), (b) the HD-001/HD-005 decision records and audit trail (which must be able to reference the decision), and (c) the git-ignored private profile.
  - [x] No tracked file deleted from history (`git log --follow data/companies/formkok.example.json` intact; only the tracking stopped). Any history purge remains a separate Human-only task.

**Binding fixture spec (Arena, 2026-09-05).** The synthetic profile is part of this task's acceptance criteria — recreate `data/companies/example-sme.json` with **exactly these rule-relevant values** (the sv/en prose may be reworded as long as it stays synthetic and free of real names; the values below may not change without Arena sign-off):

```json
{
  "id": "example-sme",
  "name": "Example SME AB",
  "country": "SE",
  "region": "Västra Götaland",
  "employees": 8,
  "revenue": 4000000,
  "foundedYear": 2023,
  "stateAidLast3Years": 0,
  "distributedProfits": false,
  "hasPrototype": true,
  "trlEstimate": 2,
  "markets": ["SE"],
  "partnersCountries": ["DK"],
  "consortiumSize": 1,
  "projectTags": ["digitalisering", "sme"],
  "partners": [{ "name": "Example Partner ApS", "country": "DK", "role": { "sv": "…", "en": "…" } }],
  "budget": { "totalSEK": 2000000, "requestedSEK": 1000000, "ownContributionSEK": 1000000 }
}
```

plus `projectSummary` / `problemStatement` / `innovation` / `euBenefit` / two `proofPoints` / two `kpis` (bilingual, synthetic; no `balanceTotal` — `derived.revenueOrBalance` must come from `revenue`).

**The five stable status assertions** (`matchGrants(exampleSme, grants, lang, now)` — must hold for **any** `lang`, any injected `now`, and any process `TZ`; verified 5/5 × TZ ∈ {UTC, Europe/Stockholm, Pacific/Auckland, Etc/GMT-14, Etc/GMT+12} × `now` ∈ {2026-09-04, 2026-09-05T22:30Z} against the engine at `51596ad`, drafts sv+en OK):

| # | Grant | Status | Stable because |
|---|---|---|---|
| 1 | `almi-finansiering` | `eligible` | no rules at all; geography `[SE]` ∋ SE even after R-2 |
| 2 | `eurostars` | `eligible` | `exists` → pass today; after T-006 `countIn([DK] ∩ EUROSTARS ∖ {SE}) = 1 ≥ min` → pass — same status, better reason; `employees` present for the two soft probes; SE ∈ EU |
| 3 | `vinnova-avancerad-digitalisering` | `conditional` | two soft fails (`consortiumSize 1 < 2`, `trlEstimate 2 < 4`); rules untouched by T-006 |
| 4 | `eic-accelerator` | `ineligible` | hard `trlEstimate 2 < 5`; still fails if T-007 raises the bar to 6; window added by T-007 cannot change status |
| 5 | `horizon-europe` | `ineligible` | hard `consortiumSize 1 < 3` today; post-T-006 the added `he-consortium-countries` also fails (1 partner < 2) — status invariant; SE ∈ EU |

Draft assertions for the fixture (allowed): `sv` draft starts `# Utkast till bidragsansökan`, `en` starts `# Grant application draft`, both contain `Example SME AB` and `Example Partner ApS`.

**T-008 must NOT assert** (so T-002 / T-006 / T-007 / T-008 do not collide):

1. Anything about `urgency`, `windowOpen` or `daysToClose` — deadline tests belong to **T-002** (`test/deadlines.test.mjs`) with the corrected calendar-date semantics. In particular do **not** re-assert `smoke.test.mjs:71-74` (`windowOpen === true` for `vinnova-innovativa-startups-2026` at `NOW = 2026-09-04`) — that date is wrong (D-8; T-002 ports it as `todo`/skip).
2. Any status for `affarsutvecklingscheckar` — T-007 splits/renames the entry (D-11) and the Göteborg-area exclusion is still open (HD-005 Q6).
3. `followUpQuestions` count or content touching `is-no-profit` (R-1 flips `distributedProfits: false` from `unknown` to `pass`) or the exact follow-up set at all (T-006 re-encodings change it).
4. `recommendation.sv === recommendation.en` or cross-language equality of any kind — R-5 makes the languages differ **by design**.
5. `score` values or full ranking order beyond "sorted by status rank" (status rank sorting itself, already covered by the smoke test, is fine to keep).
6. Grant count `=== 13` — T-007 will split an entry; use `>= 13`.

- **Notes:**
  - 2026-09-05 Arena (session 01a071b9): fixture + assertions recreated (§3 of the lost handoff `8b9cc62` never reached GitHub) and re-verified against the built engine at `51596ad` — 10/10 status assertions × 5 timezones green; `generateDraft` verified sv+en. PR #2's synthetic companies (`nordic-spark`, `vastkust-industri`) are **not** this fixture and are not approved input (BL-012).
  - 2026-09-05 Arena: **implemented on explicit Human direction** ("fortsätt i ordning", this session) — no OpenClaw/OpenCode session exists in this environment and the sandbox is branch-locked (same pattern as T-013 in PR #1). Consequence: the AGENTS.md rule "Arena must not implement tasks it reviews" is overridden for this task; the **independent Arena review is replaced by the Human's merge review** (the PR shows the full diff + AC evidence above). Pre-flight: `npm run build` clean; smoke green under `TZ=UTC` and `TZ=Europe/Stockholm`; `TZ=Pacific/Auckland` red **only** at the pre-existing BL-002/P-7 line (`daysToClose` interreg, `test/smoke.test.mjs:90` = baseline `:84+k`) — unchanged by this task, owned by T-002. CLI probes: `match` + `draft` on the synthetic file OK. Scope note: `.vscode/launch.json` (outside the original Files list) was updated because its debug configs referenced the moved profile path — logged here per workflow §6.

## T-009 — Remove/replace `scripts/publish-github.sh`

- **Owner:** Arena (PR #6 merged 2026-09-07) · **State:** DONE · **Review:** Human merge review · **Blocked by:** — (HD-006 decided)
- **Why:** B-3: one-shot bootstrap with hard-coded absolute paths and PAT push; target repo already exists; sibling repo does not.
- **Acceptance criteria:**
  - [x] Per HD-006: script deleted (`git rm scripts/publish-github.sh`).
  - [x] README no longer implies a publish flow that does not exist; distribution is the HD-002 git-dependency flow.
- **Notes:**
  - 2026-09-07 Arena: PR #6 merged into `main` as `9e0e4f9`; this branch then merged `origin/main` and kept the deletion. AGENTS.md rule 6 is updated to past tense.

## T-010 — API hardening

- **Owner:** Arena (PR #6 merged 2026-09-07) · **State:** DONE · **Review:** Human merge review · **Blocked by:** — (HD-007 decided)
- **Why:** R-6: no auth, CORS `*`, unbounded body, 500 on malformed JSON, non-object `company` accepted.
- **Depends on:** T-005 ✅
- **Acceptance criteria:**
  - [x] Malformed JSON → 400 with `{ error }`; non-object/incomplete `company` → 400 (`id|name|country` required); unknown `lang` → 400 on `/v1/*` while the console root keeps the documented Swedish fallback.
  - [x] Body limit: 1 MiB default via `SALESOS_GRANTS_MAX_BODY_BYTES`; oversized requests return 413 without client `ECONNRESET`.
  - [x] CORS origin configurable via `SALESOS_GRANTS_CORS_ORIGIN`; `X-Api-Key` is allowed in preflight.
  - [x] Optional shared-secret header (`SALESOS_GRANTS_API_KEY`, header `x-api-key`) enforced on `/v1/*` when set; `/` and `/health` remain open.
  - [x] Tests cover 400/401/404/413/CORS and CLI bind behaviour; README documents API security.
  - [x] `cli.ts server` accepts `--host`; `startServer` defaults to `127.0.0.1` per HD-007 sidecar outcome, with `SALESOS_GRANTS_HOST` override. The deploy script is **not** re-landed; production deploy stays Human-owned.
- **Notes:**
  - 2026-09-07 Arena: PR #6 merged into `main` as `9e0e4f9`; this branch merged it. Local PR #6 evidence was 59/59 tests × five TZs plus legacy smoke; after merging with T-021 this branch verifies 62/62 tests × five TZs plus legacy smoke.

## T-011 — Docs alignment

- **Owner:** Arena · **State:** DONE (PR #3 merged 2026-09-06) · **Depends on:** T-005 ✔, T-006 ✔ — implementerad på omergad PR #3 enligt sittande undantagsmönster (Human-direktiv "fortsätt").
- **Acceptance criteria:**
  - [x] README/DATA-MODEL/ARCHITECTURE beskriver exakt vad som är implementerat: validatorns kontrakt (README "Lägg till ett nytt bidrag" listar obligatoriska fält + op-krav inkl. `countIn` min ≥ 1 — verifierat mot `validateGrant` i `catalog.ts` rad för rad, D-3 stängd); ops med strikt `eq` + närvaro-bara `exists` (D-6, T-005-pass); implicit geografiregel + geo.ts-mängder; `unknownSoftRules`; rekommendation per språk (T-006-pass); katalogräkning 14 (T-007-pass). README "Hur matchningen fungerar"-avsnittet omskrivet till faktiskt beteende.
  - [x] README "VS Code": följde först den dåvarande `0.0.0.0`-bindningen; efter T-010/HD-007 är standarden loopback igen (`127.0.0.1`) med `--host 0.0.0.0` som explicit override.
  - [x] "Framtida utbyggnad"-bullets konverterade till **T-014…T-018** (BLOCKED, ägarlösa) + fyndet D-12 blev **T-019**; ARCHITECTURE:s roadmap-avsnitt pekar numera på dem.
  - [x] Arena review-verdict i PR #3 — **PASS** (T-011/T-012-gemensam sektion, 2026-09-05; push-run `33996780510` grön, PR-checks 7/7, mergeable CLEAN).
- **Notes:** README:s engelska avslut är uppdaterat till 16 bidrag efter T-021. Statusrader i STATUS.md uppdaterade.

## T-012 — Dead-code cleanup

- **Owner:** Arena · **State:** DONE (PR #3 merged 2026-09-06) · **Depends on:** T-006 ✔ — implementerad på omergad PR #3 enligt sittande undantagsmönster.
- **Files:** `src/api/server.ts` (unused re-export, unused `options`), `src/engine/deadlines.ts` (`fmt` lang param), `src/engine/match.ts` (`void lang`), `src/cli.ts:73` (dummy company → call `computeUrgency` directly)
- **Acceptance criteria:**
  - [x] Alla fyra poster borttagna: `server.ts` — död re-export `export { matchGrant }` bort + oanvänt `options`-argument i `createServer()` (`startServer` anroper `createServer()`, `ServerOptions` finns kvar för `startServer`); `deadlines.ts` — `fmt(dateIso)` (lang-parameter var död, kommentaren säger själv att ISO är entydigt), 8 anropssajter städade; `match.ts` — `followUpQuestions(matches)` utan `lang` + `void lang;` bort; `cli.ts` — `show` anropar `computeUrgency(g, lang)` direkt i stället för en dummy-`matchGrant`.
  - [x] Publik exportsurface i `src/index.ts` **orörd** (byte av exporterna = noll; `createServer` är exportnamns-identisk — parameterlistan smalnade av, vilket är själva punkten med punkten).
  - [x] Build + tester gröna: svit **49 pass / 0 fail / 0 todo**; CLI-rök (`list`, `show eurostars` — oförändrat svarsinnehåll, urgency fältet oförändrat); API-testerna gröna (anropar `startServer`).
  - **Addendum 2026-09-06 (PR #2-merge):** `src/api/server.ts` togs om hand av PR #2 — de två server-posterna är i slutläget "moot" (deras omskrivning hade varken död re-export eller onödig `options`-parameter kvar; se §"Integrering av PR #2"). Publik exportyta i `src/index.ts` fortsatt orörd (union bekräftad, sviten 50/50 + smoke grön).
  - [x] Arena review-verdict i PR #3 — **PASS** (T-011/T-012-gemensam sektion, 2026-09-05; push-run `33996780510` grön, PR-checks 7/7, mergeable CLEAN).

## T-013 — Revert `32acea7` (deploy script) via PR

- **Owner:** Arena (branch prepared) · **State:** DONE · **Review/merge:** Human (PR #1 merged 2026-09-05)
- **Why:** BL-011 / HD-010. `scripts/deploy-sidecar.sh` + `deploy/salesos-grants.service` install a systemd unit that the script says binds `127.0.0.1` but which actually binds `0.0.0.0` (verified). It also pins `75ea1c2`, which carries R-1/2/3/6/10. A deploy artefact reached `main` without task, owner, PR or review.
- **Scope:** pure `git revert 32acea7` — no other change. `19cbd02` (`.vscode/`) is left in place. Prepared in a throwaway worktree from `origin/main@19cbd02`, verified (exact inverse; build+tests green), then cherry-picked onto the Arena session branch — Arena is bound to a single branch, so no separate `task/` branch was pushed.
- **Files:** `scripts/deploy-sidecar.sh` (deleted), `deploy/salesos-grants.service` (deleted)
- **Acceptance criteria:**
  - [x] Revert commit is a clean inverse of `32acea7` (`git diff 75ea1c2 <revert-tip> -- scripts/deploy-sidecar.sh deploy/` is empty).
  - [x] Build + smoke tests unaffected (the reverted files are not imported anywhere).
  - [x] PR opened: **#1** https://github.com/GuyverX2/salesos-grants/pull/1 (from `arena/01a06e74-salesos-grants`; carries T-001 governance files + the T-013 revert as separate commits).
  - [x] Human merges (or declines with a note in HD-010). **Merged 2026-09-05 04:03 UTC** by the Human; `main` is now the merge commit `51596ad`.
- **Notes:**
  - 2026-09-05 Arena: prepared; re-landing the script is explicitly part of T-010's AC.
  - 2026-09-05 Arena (session 01a071b9): merge verified via `gh pr list --state all` → state `MERGED`; state flipped → **DONE**.

---

## T-014 — Persistence: applications and status per company

- **Owner:** — · **State:** BLOCKED (delvis löst i main via PR #2: `src/persist.ts` + `data/runtime/` + `/v1/applications`) · **Review:** Arena
- **Why:** Today the module is stateless; SalesOS needs per-company application status to track a pipeline. Converted from an ARCHITECTURE roadmap bullet by T-011; PR #2 delivered the local store (2026-09-06).
- **Återstående omfang (när prioriterad):** kanal till SalesOS-data (inte filbaserat), + HD-008 (host) först.
- **Acceptance criteria:** _(to be specified by owner when picked up)_.

## T-015 — Deadline reminders (webhook)

- **Owner:** Arena (local retry via PR #6) · **State:** DONE · **Review:** Human merge review
- **Why:** Missed windows are the most common customer-facing failure mode; a webhook when `daysToClose` drops below a threshold closes the loop. Converted from an ARCHITECTURE roadmap bullet by T-011; PR #2 delivered preview/dry-run machinery.
- **Scope closed here:** local reminder preview/ICS/dispatch semantics. A future live SalesOS CRM/webhook contract belongs under T-014/host-integration once the host code location and payload contract exist.
- **Acceptance criteria:**
  - [x] Preview + ICS + `/v1/reminders` exist (PR #2/PR #3 integration).
  - [x] `fireDispatch` retries 429/500/502/503/504 up to 3 attempts with backoff; other 4xx are not retried; empty reminder list returns 204 without fetch (`test/dispatch.test.mjs`).
- **Notes:**
  - 2026-09-07 Arena: PR #6 merged into `main`; this branch carries `src/engine/dispatch.ts` and `test/dispatch.test.mjs` after merging `origin/main`.

## T-016 — More countries and languages

- **Owner:** — · **State:** BLOCKED (awaiting Human prioritisation) · **Review:** Arena
- **Why:** `LocalizedText` already supports more keys than `sv`/`en`; the i18n string table + catalog content must follow before a third language is real. Converted from an ARCHITECTURE roadmap bullet by T-011.
- **Acceptance criteria:** _(to be specified by owner when picked up)_.

## T-017 — AI autofill of CompanyProfile

- **Owner:** — · **State:** BLOCKED (awaiting Human prioritisation) · **Review:** Arena
- **Why:** Manual profile entry loses customers; registry data (Bolagsverket/UC) can prefill employees/revenue/foundedYear. **Note:** AI inference of facts carries the class of risk that produced R-1…R-10 — any autofill must keep `unknown`-semantics and never synthesise values silently. Converted from an ARCHITECTURE roadmap bullet by T-011.
- **Acceptance criteria:** _(to be specified by owner when picked up)_.

## T-018 — Calibrate scoring weights against outcomes

- **Owner:** — · **State:** BLOCKED (delvis förberett i main via PR #2: `learnWeights` + valfri `ScoreWeights`-parameter i `matchGrant`/`matchGrants`) · **Review:** Arena
- **Why:** `score` blends tag overlap and rule results with hand-picked weights; once granted/rejected outcomes exist they can be validated. Depends on T-014 for outcome data (som PR #2 nu lokal-löser via persistenslagret; validering återstår).
- **Acceptance criteria:** _(to be specified by owner when picked up)_.

## T-019 — Engine: region conditions (D-12)

- **Owner:** Arena (PR #6 merged; earlier duplicate implementation exists in PR #4 history) · **State:** DONE · **Review:** Human merge review · **PR:** #6 merged; PR #4 now carries T-021 as active payload
- **Why:** T-007's VGR split exposed that the rule DSL cannot compare scalar strings (`company.region` against a value); region conditions were expressed in customer-visible prose only, never as enforceable rules before this task. A small `eq`-for-strings extension (or a dedicated `region` rule type) makes VGR/Region-Stockholm-style scopes machine-checkable. HD-005 Q6 is resolved for now: the older Göteborg-area exclusion is **not** encoded because it is absent from the 2026 VGR pages; both VGR entries carry a `watchFor` notice.
- **Depends on:** T-006 ✔ · **Files:** `src/engine/match.ts`, `src/types.ts`, `src/catalog.ts`, `data/grants/2026.json`, `docs/DATA-MODEL.md`, `docs/ARCHITECTURE.md`, `README.md`, `test/{match,catalog,smoke}.test.mjs`
- **Acceptance criteria:**
  - [x] `eq` supports string operands in addition to number/boolean with strict equality only: a profile field must be the same primitive type as `rule.value`; mismatched/missing values return `unknown`, never coerced. Existing T-006 invariant preserved (`distributedProfits: 0` → `unknown`, not false). Evidence: `src/engine/match.ts`; `test/match.test.mjs` P-1 + P-2/T-019.
  - [x] `EligibilityRule.value` type + validator contract accept non-empty string values for `eq`; numeric comparisons still require numeric operands and reject strings. Evidence: `src/types.ts`, `src/catalog.ts`, `test/catalog.test.mjs` subtest “validator accepts set ops + strict eq values (boolean/string); numeric ops reject strings”.
  - [x] VGR Digitaliseringscheck + Internationaliseringscheck encode the already-sourced `company.region === "Västra Götaland"` hard rule. The customer-visible caveat now says the engine checks region and does not encode the older Göteborg-area exclusion because it is absent from the 2026 VGR pages (HD-005 Q6). `checkedOn` remains the source verification date; no new funding fact is invented. Evidence: `data/grants/2026.json` (`vgdc-region`, `vgic-region`, watchFor text).
  - [x] Regression tests cover region `pass` / `fail` / `unknown` for VGR and confirm the Göteborg-area exclusion is still not encoded. A Swedish company outside Västra Götaland becomes `ineligible` for both VGR vouchers; missing `region` becomes `needs-review`. Evidence: `test/match.test.mjs` P-2/T-019 and `test/smoke.test.mjs` (Nordic Spark Stockholm → VGR ineligible; sparse profile → VGR needs-review).
  - [x] Existing binding probes remain true, including the T-006 no-coercion boolean test and the five synthetic `example-sme` status assertions. Evidence: `npm test --silent` 50/50; Formkök private probe remains 11/2/1/0 because region is `Västra Götaland` and Göteborg-exclusion is not encoded.
  - [x] README + DATA-MODEL + ARCHITECTURE describe strict string `eq`, region rules, and the HD-005 Q6 boundary. Evidence: `README.md`, `docs/DATA-MODEL.md`, `docs/ARCHITECTURE.md`.
  - [x] Verification: `npm run build && npm test` = 50/50 + legacy-smoke; 5-TZ matrix (UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney) green. Evidence commands run 2026-09-06: `npm run build`, `npm test --silent`, and the five `TZ=… npm test --silent` runs all pass 50/0/0. GitHub Actions still fails at 0 steps due BL-014, not content.
- **Notes:**
  - 2026-09-06 OpenClaw/Arena: Historical at claim time: BL-014 was Human-only (Actions settings/billing/rerun) and HD-006/HD-007 still blocked T-009/T-010, so Human's queue order prioritised T-019; claimed on fixed Arena branch `arena/01a0744e-salesos-grants` before code.
  - 2026-09-07 Arena: PR #6 merged an equivalent T-019 implementation to `main` together with T-009/T-010/T-015. PR #4 was refreshed on top of `origin/main`; T-019 is now DONE and the active PR #4 delta is T-021 catalog expansion plus reconciliation.
  - 2026-09-06 Arena: implementation commit `c0fdb01` pushed; PR #4 opened. Push run `34003981054` and PR run `34003987317` both reproduce BL-014 (all six `build-test` jobs fail in ~2–4 s with zero steps); GitGuardian passes; PR is mergeable according to GitHub metadata pending checks/Human review. Follow-up governance head `4382df7` also reproduces BL-014: push run `34004531777`, PR run `34004534379` (6/6 zero-step failures). API diagnostics: workflow is active, failed check-runs expose no output summary, Actions permissions endpoint is 403.

---

## Integrering av PR #2 (merge-commit `0950902` på sessionsbranchen, 2026-09-06)

**Händelse:** Human mergeade PR #2 (`feat: agent console, pipeline and deadline radar`, `6792c41` → main `2e5e640`) trots att BL-012/HD-011 markerade "hold". HD-011 är därmed besvarad genom handling (se HUMAN-DECISIONS.md). PR #3 stod i konflikt; löst med `git merge origin/main` in i sessionsbranchen (en enda merge-commit — ingen historikskrivning, alla resolutions granskningsbara på ett ställe). Tidigare shallow-klon fördjupades (`git fetch --unshallow`) för att få merge-bas.

**Konfliktlösningspolicy (deklarerad här, i PR-texten och i BL-013):**
1. **Mänskligen bekräftade specifikationer vinner över onaturlig kod** — T-006:s bindande spec (ingen 0/1-tvingning, `[]` = besvarat, geografi-regelns semantik, tvåspråkig recommendation) och T-005:s validator.
2. **PR #2:s tillägg bevaras** när de inte strider mot (1): agent-console (web/), persistens (`data/runtime/`), reminders/ICS/dispatch (dryRun), completeness, briefing, strategy, aid-headroom, outcomes/`learnWeights` + valfri `ScoreWeights` (T-018-riktning), checklistor, två nya syntetiska profiler, extra API-rutter, `agents.ts`-orkestrering.
3. **Inget "tyst fixande" av PR #2:s säkerhetsyta** — nya rutter ärvs oförändrade; CORS/utlämningsfrågan ligger kvar i T-010/HD-007 (Human-beslut), inte löst under ett duntäcke.

**Konflikt-för-konflikt:**
- `src/engine/match.ts` — **union**: T-006-motor (strikt boolean-eq, `countIn`/`includesAny` via `geo.ts`, implicit geografi-regel, `unknownSoftRules`, `partsFor`) **+** PR #2:s `ScoreWeights?`-parameter (additiv, samma beteende när utelämnad). `asBool` borttagen (avvisad i spec §1). PR #2:s `exists([])→unknown` **behållen** (vakant idag — inga array-fält använder `exists` efter T-006-omkodningen; dokumenterat här + BL-013).
- `src/api/server.ts` — **PR #2:s version** (helny struktur med statisk servering + rutter). T-012:s två server-punkter blev moot (ingen död re-export, `_options` redan markert oanvänt där).
- `src/types.ts` — auto-merge (deras nya typer + mina RULE_OPS/`unknownSoftRules`/boolean `value`); byggts grönt.
- `src/index.ts` — auto-merge (bådas exports; inga dubbletter).
- `src/cli.ts` — auto-merge: deras nya kommandon (briefing/strategy/calendar/reminders) + min T-012 (`show` kallar `computeUrgency` direkt utan dummy-match).
- `package.json` — **union med T-002/T-003/T-004-infrastruktur som vinnare**: version 0.3.0 (deras), `engines >= 20.11` + `prepare` (mina, HD-003-ratade), `test` kör **båda** sviterna (`node --test test/*.test.mjs` + `node test/smoke.test.mjs` — notera: globen matchar smoke-filen också, den körs alltså två gånger; ofarligt men medvetet — testerna är deterministiska). `files[]` = T-008:s åtstramning (D-5), **utan** `web`/`docs` — se BL-013 (3).
- `.gitignore` — union (`data/companies/private/` HD-001 + `data/runtime/` deras persistens).
- `README.md` — union: deras Agentkonsol-sektion + CLI-rader portade till syntetiska profiler som finns kvar post-T-008 (`formkok.example.json`-referenser borttagna — filen är borttagen från spårat träd, se T-008/HD-001); mina sektioner (matchningsfunktion, VS Code 0.0.0.0-korrigering, 14 bidrag) orörda.
- `docs/ARCHITECTURE.md` — union: lagerschema listar båda motorvärldarna (geo.ts + completeness/briefing/reminders m.fl.); roadmap-uppdelning: levererat-via-PR #2 listat uppe, återstående T-016/T-017/T-019 nedan.
- `docs/DATA-MODEL.md` — union (min MatchResult/geo-sektion först, deras ApplicationRecord/CompletenessReport/OrchestrationResult efter).
- `test/smoke.test.mjs` — **behållen (deras)** och portad till speccens värld: sparseCo ersätter den PII-flaggade formkok-fixturen (T-008), nya förväntningar dokumenterade i testens kommentarer (eurostars/interreg → needs-review vid saknad partnerarray post-T-006; startups `windowOpen === false` + "om 38 dagar" post-T-007 D-8; VGR-split: soft-prioritetsregler → conditional för stora profiler, eligible för komplett SMF — regionvillkoret är text tills T-019/D-12).

**Verifiering efter merge (2026-09-06):** build ren; `npm test` = node --test **50/50 pass / 0 fail / 0 todo** + legacy-smoke grön ("14 grants, match, urgency, draft, API, agents, pipeline"); TZ-matris (UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney) grön för båda sviterna; kundprob (privat profil, återställd från origin/main-blob) **11/2/1/0 oförändrat** med `interreg-oks` ineligible. PII-skanning av PR #2:s två profiler: rena (inga personnamn/e-poster/telefonnummer).

**Uppgiftspåverkan:** T-014 (persistens), T-015 (reminders/webhook-dispatch dryRun) och T-018 (ScoreWeights/learnings-hooks) är **delvis levererade i main via PR #2** — se respektive sektion. Återstående scope där är SalesOS-kanalen (T-014), icke-dryRun-dispatchpolicyn (T-015 → HD-007) samt validering mot verkliga utfall (T-018).

---


## T-020 — D11 nordic catalog investigation (DK/NO/FI)

- **Owner:** Arena (PR #5 merged by Human 2026-09-06) · **State:** DONE · **Review:** Human merge review
- **Why:** D11 needs a governed route for Denmark/Norway/Finland catalog expansion without inventing facts or overloading the language track (T-016).
- **Depends on:** T-005 ✔, T-007 ✔ · **Blocked by:** — (HD-012 gates future catalog encoding/schema deltas only; WP0/WP1 docs are complete).
- **Files:** `docs/design/d11-nordic-catalog-investigation.v1.md`, `docs/design/d11-sources-dk.md`, governance docs. **No** `data/grants/**` changes in PR #5.
- **Acceptance criteria:**
  - [x] WP0 investigation plan documents file layout (`dk|no|fi-2026.json`), schema gaps (DKK/NOK, SEK profile thresholds, Finland timezone), EU de-dup policy and no invented facts.
  - [x] WP1 Danish source sheet records primary-source findings for Innobooster, SMV:Digital as a gap, and Eurostars as non-duplicate context.
  - [x] `data/grants/` remains untouched by the investigation task.
  - [x] Future Nordic encoding remains blocked by HD-012 until Human decides layout/currency/timezone/batch policy.
- **Notes:**
  - 2026-09-06 Arena session `01a07461`: PR #5 merged into `main` as merge commit `5880653`; integrated into PR #4 by merging `origin/main` and preserving the newer post-PR3 board/status.

## T-021 — Catalog expansion: September 2026 sourced opportunities

- **Owner:** Arena (impl. after HD-013 default approval) · **State:** REVIEW · **Review:** Human merge review
- **Why:** The September 2026 reconnaissance found several current or near-term Swedish/EU opportunities that could improve the catalog, but `AGENTS.md` §3.4 forbids changing grant amounts, thresholds, deadlines, eligibility rules or source URLs until the Human confirms the domain facts.
- **Depends on:** T-005 ✔, T-006 ✔ · **Blocked by:** — (HD-013 decided: implement candidates 1–2 only)
- **Files:** `data/grants/2026.json`, `test/{catalog,match,smoke}.test.mjs`, `README.md`, `docs/DATA-MODEL.md` if the final encoding adds or clarifies data-contract semantics.
- **Approved scope (HD-013 default):**
  - Add Vinnova `Test och demo för Små och Medelstora företag 2026`.
  - Add Energimyndigheten `Clean Energy Transition Partnership utlysning 2026`.
  - Do not add LIFE `LIFE-2026-CET-INDUSTRY`, I3 `I3-2026-INV1/INV2a`, Klimatklivet 2026/2027 or Innovation Fund IF26 as active catalog entries in this task; leave them as watch/research backlog.
- **Acceptance criteria:**
  - [x] Add **only** HD-013-confirmed opportunities. Implemented IDs: `vinnova-test-demo-smf-2026`, `energimyndigheten-cetpartnership-2026`. Closed/not-yet-published/watch candidates (IF25/IF26, LIFE, I3, Klimatklivet) were not added as active matchable grants.
  - [x] Every new catalog entry follows the data protocol: official `sources[]`, `checkedOn: 2026-09-07`, bilingual `name/summary/bestFor/watchFor`, accurate sourced `applicationWindow` dates/notes, and no private/customer data.
  - [x] Eligibility encoding uses existing strict T-006/T-019 semantics only: Vinnova has an obvious-SME employee hard gate plus prototype-readiness soft gate; CETPartnership uses `countIn(partnersCountries, [ANY], min: 2, excludeApplicantCountry: true)`. Requirements not modelled by `CompanyProfile` (EU SME turnover/balance, Art. 28 cap, Swedish non-research organisation, module restrictions) are explicit in `watchFor`.
  - [x] Exact test expectations intentionally updated: catalog count 16; SE-only geography list includes both new entries; P-5 histogram becomes `eligible: 12`, `needs-review: 3`, `ineligible: 1`; T-006 no-coercion/geography/bilingual and T-019 region invariants remain green.
  - [x] `npm run build && npm test` is green. After PR #6 is integrated the current suite is **62 pass / 0 fail / 0 todo** plus legacy smoke (16 grants); TZ matrix green: UTC, Europe/Stockholm, America/New_York, Asia/Tokyo, Australia/Sydney.
  - [x] README and `docs/DATA-MODEL.md` updated for catalog count/source-date wording; no data-contract semantics changed.
- **Notes:**
  - 2026-09-07 Arena/OpenClaw: created from official-source reconnaissance only; no data/code change made until HD-013 was answered. Human then selected the recommended default (`default_1_2`): implement candidates 1–2 only. T-021 claimed by Arena on the fixed session branch.
  - 2026-09-07 Arena: implementation commit `e15897a`; local verification before PR #6 merge `npm run build && npm test` → 50/0/0 + legacy smoke with 16 grants; after integrating PR #6, `npm run build && npm test` and TZ matrix UTC/Stockholm/New_York/Tokyo/Sydney are 62/0/0 + legacy smoke. First TZ-loop attempt used slash-containing `/tmp` filenames and failed before running non-UTC tests; rerun with sanitized names was green.
  - 2026-09-07 Arena: merge-refresh commit `4464dbd` pushed to PR #4 and PR body/title updated (`T-021: sourced September catalog expansion`). PR #4 is OPEN/MERGEABLE; BL-014 still reproduces on refreshed PR #4 heads (zero-step build-test failures; GitGuardian passes).

## Dropped / superseded

_(none yet)_
