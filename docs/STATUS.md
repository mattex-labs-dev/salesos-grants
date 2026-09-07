# STATUS — `salesos-grants`

_Snapshot maintained by OpenClaw at session end and by Arena at each audit. Newest first._

## 2026-09-07 — Arena session `01a078e3`: HD-012 formalized, T-021 queued as the next prerequisite

| Item | Value |
|---|---|
| Decision captured | The structured ask-user answers for **HD-012** are now formalized in `HUMAN-DECISIONS.md`: keep `data/grants/2026.json`, add `dk|no|fi-2026.json` later, do **not** use note-only/local-FX shortcuts, do **not** duplicate EU programmes, and use the first shortlist already evidenced in WP1–WP3. |
| Consequence | Nordic encoding is **still blocked**, but no longer by an open Human decision. It is now blocked by a concrete engineering prerequisite: **T-021** (`docs/design/t021-nordic-model-prereqs.v1.md`). |
| T-021 | New task defined: additive multi-currency model support + fail-closed monetary rule semantics + optional per-grant timezone + test cleanup away from exact global grant-count locking. |
| No code/data movement | This step changed governance/design files only. `data/grants/`, runtime code, and schema implementation remain untouched. |
| Verification | No test rerun in this micro-step because the branch change is docs/governance only; the latest code-state verification on this branch remains `npm ci --silent`, `npm run build --silent`, `TZ=UTC npm test --silent`, `TZ=Pacific/Auckland npm test --silent` = green earlier the same day. |
| PR impact | PR #7 should now describe **WP2/WP3 + HD-012 decided + T-021 queued**, rather than an unresolved decision gate. |
| Next | Next in-order execution candidate is **T-021**. Only after T-021 lands should T-020 resume with the first encoded Nordic rows. |

## 2026-09-07 — Arena session `01a078e3`: T-020 WP2 Norge + WP3 Finland, branch refreshed to current `main`

| Item | Value |
|---|---|
| Branch / base | `arena/01a078e3-salesos-grants`, refreshed by merging `origin/main` = **`9e0e4f9`** (PR #6 merged after the previous governance-only push). |
| Queue decision | Per Human instruction (**ignore GitHub Actions/billing as a stop signal**), next in-order work continued under **T-020** rather than pausing on BL-014. |
| Scope | **WP2 + WP3** delivered: `docs/design/d11-sources-no.md` and `docs/design/d11-sources-fi.md`. **No** `data/grants/` edits, no schema edits, no invented catalog facts. |
| Norway findings | Strong first NO candidates documented from primärkällor: **Innovasjon Norge innovasjonskontrakter** (rolling, min 1 MNOK, pilotkundssamarbete) and **SkatteFUNN** (`type: tax`, 19 %, guarantee date 2026-09-01, rolling call). **Forskningsrådet IPN industri og tjenestenæringer 2026** documented as a plausible third NO row, but not default in the first batch because partner/FoU-supplier logic is harder to encode safely. |
| Finland findings | **Business Finland Sprint** documented from the active call opened 2026-09-01 and positioned as the first FI flagship. **Tempo** is explicitly closed and must not be resurrected from old guides. `yrityksen kehittämisavustus` is documented as a **regional** FI path, not a falsely national one. |
| Guardrails kept | Altinn marked as **index only**; NORSIS remains **closed as a source**; HD-012 / BL-015 still block only WP5/WP6 (schema + encoding), not the source-sheet investigation track. |
| Verification | Post-merge local verification rerun this session after conflict resolution: `npm ci --silent`, `npm run build --silent`, `TZ=UTC npm test --silent`, `TZ=Pacific/Auckland npm test --silent` — green. |
| PR handling | The already-open branch PR can now be treated as **refreshed/superseded** rather than stale: it includes the `main` merge and the next queue artifacts (WP2 + WP3). |
| Next | **WP4 / HD-012** decision point. A compact decision pack now exists in `docs/design/d11-hd012-decision-pack.md`; after Human answers, the next step is WP5 schema-only or WP6 first encoded rows depending on that outcome. |

## 2026-09-07 — Arena: T-019 region eq + T-015 dispatch retry on PR #6

| Item | Value |
|---|---|
| T-019 | Strict string `eq`; VGR vouchers hard-require `region === "Västra Götaland"`; Göteborg exclusion **not** encoded (HD-005 Q6). Same semantics as open PR #4 at the time |
| T-015 local | `fireDispatch` retries 429/5xx (3 attempts); other 4xx not retried |
| Verification | `tsc` clean; `npm test` **62/62** + smoke |
| Still Human (at that point) | Merge PR #6 (now done on `main`); resolve/close PR #4; BL-014 Actions; host/data decisions for later tasks |

## 2026-09-06 — Arena session `01a073a4`: T-009 + T-010 implemented (REVIEW); HD-002/006/007/008 recorded; tree-synced to `main` = `0278e33`

| Item | Value |
|---|---|
| Baseline | This branch was cut from `51596ad`, but `origin/main` had moved to `0278e33` (PR #3 merged: T-002…T-012 REVIEW, v0.3.0) — a new unrelated root in that earlier session. Synced via tree copy (`git read-tree --reset -u origin/main`), no history merge, no force-push. Local implementation work (T-009/T-010) committed on top. |
| HD outcomes (Human "godkänn allt" 2026-09-06) | **HD-002** git-dependency + `prepare` (already on `main`); `web/` stays out of the npm package → BL-013 closed. **HD-006** delete publish script → T-009. **HD-007** internal sidecar → T-010. **HD-008** standalone is the product; host runs on a Hetzner VPS (code location unknown) |
| T-009 | `scripts/publish-github.sh` removed (`git rm`); README has no publish flow; AGENTS.md rule 6 updated → REVIEW |
| T-010 | 400/401/404/413 handling, 1 MiB body limit, CORS env, API key, `--host` + `127.0.0.1` default; README/API docs updated → REVIEW |
| T-019 | Not reimplemented in that session because PR #4 already owned it |
| Verification (that session) | `tsc` clean; `node --test test/*.test.mjs` **59/59** × 5 TZ; `test/smoke.test.mjs` green × 2 TZ; CLI smoke green |
| Pending Human (then) | Merge PR #4; merge PR #6; BL-014; HD-004 required checks |
## 2026-09-06 (pm) — Arena session `01a07461`: T-020 WP1 källblad DK

| Item | Value |
|---|---|
| Branch | `arena/01a07461-salesos-grants` (PR #5, påbyggnad på WP0) |
| Scope | `docs/design/d11-sources-dk.md`. **Ingen** JSON i `data/grants/` |
| Innobooster | Primär 4. pulje öppen t.o.m. **2026-10-15 kl 12:00**; hub «lukket» ignoreras. Bindande = PDF maj 2026 (länkad, inte sidläst) |
| SMV:Digital | Lucka — ingen öppen 2026-primärsida; sekundär (Dansk Erhverv) avvisad |
| Eurostars | Ingen dubblett. IFD-tak 300 k€/DK-partner → ev. `watchFor` på befintlig post |
| Next | «Kör nästa» → WP2 källblad NO |

## 2026-09-06 — Arena session `01a07461`: D11 utredningsupplägg (T-020 WP0)

| Item | Value |
|---|---|
| Branch / HEAD | `arena/01a07461-salesos-grants`, cut from `origin/main` = **`0278e33`** (merge of PR #3) |
| Scope | **T-020 WP0** — `docs/design/d11-nordic-catalog-investigation.v1.md`. **Ingen** kod, **inga** rader i `data/grants/` |
| D11 | Samma schema (sv/en, `sources[]`+`checkedOn`); filer `dk\|no\|fi-2026.json` när HD-012 + källblad tillåter. Motorn läser redan `*.json` |
| NORSIS | Stängd som källa (NorSIS → NSM 2023, inte SMF-givare). NO-portaler: Innovasjon Norge, Forskningsrådet, SkatteFUNN |
| DK / FI | Kandidatportaler utpekade (Innovationsfonden / Virksomhedsguiden; Business Finland / elinvoimakeskus). Inga belopp/datum som katalogfakta |
| HD-012 | OPEN — filnamn, DKK/NOK, SEK-profilfält, FI-tidszon, EU-dedup, första batchstorlek |
| T-016 | Kvar BLOCKED (språkspår). Avgränsad mot T-020 |
| PR #4 | Annan session (`arena/01a0744e`, T-019). Ej rörd |
| Host-repo | `GuyverX2/salesos` 404 med sessionstoken — D11 behöver det inte |
| Next | WP1 källblad DK — **gjord samma dag** (se raden ovan) |

## 2026-09-05 (pm) — Arena session `01a071b9`: PR #1 merged; T-006/T-008 binding specs recorded; PR #2 triaged (BL-012/HD-011)

| Item | Value |
|---|---|
| Branch / HEAD | `arena/01a071b9-salesos-grants`, cut from `origin/main` = **`51596ad`** (merge of PR #1) |
| Verification (handoff step 1) | **PR #1 MERGED** 2026-09-05 04:03 UTC by Human → **T-013 DONE**, BL-011(b) ✔. Branch protection: API still 403 — cannot verify `protected=true`, treated as enabled per HD-010(4) (BL-011(a) open). `origin/main` tip authored by `GuyverX2` — **no new `agent@arena.local` commits on `main`** |
| Handoff note | Previous session's `docs/ai-development/NEXT-SESSION-BRIEF.md` (local commit `8b9cc62`) never reached GitHub → its §2/§3 were **recreated and re-verified in this session, now binding in `TASKS.md` under T-006 / T-008** |
| HD-005 | Rows **1–5 confirmed ✔** by Human → T-006 fact-unblocked (still needs T-005); T-007 gated only on Q6 (Human e-mails `foretagsfinansiering@vgregion.se` re Göteborg exclusion) |
| T-006 spec | Ops `countIn`/`includesAny` + named sets (`EU`, `EEA`, `EUROSTARS`, `HE_ASSOCIATED`, `INTERREG_OKS`, `ANY`), boolean `eq` (no 0/1 coercion), implicit `geography` rule, re-encoding map for all 8 `exists` rules, corrected probes **P-1…P-5** (Formkök delta: only `interreg-oks` → `ineligible`; Eurostars stays `eligible` — PL/LT/LV are Eurostars countries). Op names pre-agreed for T-005 |
| T-008 fixture | Canonical `data/companies/example-sme.json` spec + **5 stable status assertions** (verified 5/5 × 5 TZ × 2 `now` against engine @ `51596ad`) + must-not-assert list (no urgency, no `affarsutvecklingscheckar`, no follow-up-set asserts, no sv≡en, no scores, `>= 13` grants) |
| PR #2 | OPEN, untasked (`6792c41`): agent console + pipeline + deadline radar + web/ assets; overlaps T-002/T-006/T-008/T-010 unclaimed → **BL-012 / HD-011 OPEN** (recommend: hold, do not merge). Merging it would *not* re-land the reverted deploy script |
| Tasks | 19 defined (T-014…T-019 new, from the converted roadmap + D-12) · **9 REVIEW (T-008, T-002, T-003, T-004, T-005, T-006, T-007, T-011, T-012 — Arena impl. on explicit Human direction, all in PR #3)** · 8 BLOCKED (T-009 HD-006, T-010 HD-007, T-014…T-019 — varav T-014/T-015/T-018 delvis levererade i main via PR #2; T-007's Göteborg-exclusion sub-item still awaits HD-005 Q6) · 2 DONE (T-001, T-013) |
| **PR #2 integrerad** | **2026-09-06: Human merged PR #2 (`2e5e640`) trots HD-011-hold → PR #3 mergelöst med union: T-006-specen vinner (ingen `asBool`, strikt eq bevaras, geografi-regel + countIn + partsFor + unknownSoftRules), PR #2:s funktioner behållna (agents/web/persist/reminders/ics/strategy/aid/outcomes/checklists/static + 2 syntetiska profiler). Svit 50/50 + legacy-smoke grön × 5 TZ; kundprob 11/2/1/0. `main` bär `asBool` tills PR #3 merge:as — se BL-013. Full resolution-logg: TASKS.md §"Integrering av PR #2".** |
| T-003 evidence | `npm i github:GuyverX2/salesos-grants#<branch>` i scratchprojekt → `require('@salesos/grants')` OK (13 grants; `prepare` byggde `lib/`). Sandbox-anm.: codeload-nedladdning kräver `NODE_EXTRA_CA_CERTS` (e2b-proxy-CA); git+file:// bevisade samma mekanism offline |
| T-002 evidence | TZ loop `UTC · Europe/Stockholm · Pacific/Auckland · Etc/GMT-14 · Etc/GMT+12` → **26/26 green each**; P-5 ranking byte-identical (TZ=UTC); draft byte-identical for fixed `now`; D-8 assertion todo-marked, not locked in; **BL-002 CLOSED** |
| Pending Human | **Merge PR #3**, **HD-011** (PR #2), **HD-005 row 6** (VGR e-mail), HD-002, HD-006, HD-007, HD-008 |

### Routing for OpenClaw (next session) — from the handoff, confirmed

| Order | Task | Owner | Branch | Notes |
|---|---|---|---|---|
| **1** | **T-008** PII redaction + synthetic fixture | ~~OpenCode~~ **Arena impl.** (Human direction) | `arena/01a071b9-salesos-grants` (branch-locked, T-013 pattern) | **→ REVIEW in PR #3** (carries governance commit + T-008 commit); AC ticked with evidence in TASKS.md; Human review substitutes for Arena review |
| **2** | ~~**T-002**~~ → **REVIEW** | Arena impl. (Human direction) | `arena/01a071b9-salesos-grants` | in PR #3; AC evidence in TASKS.md |
| 3 | ~~T-003~~ → **REVIEW** | Arena impl. | `arena/01a071b9-salesos-grants` | i PR #3 (`cacd1d5`); git-install verifierad |
| 4 | ~~T-004~~ → **REVIEW** | Arena impl. (Human direction; se dep-undantaget i TASKS.md) | `arena/01a071b9-salesos-grants` | i PR #3 (`fc7b1cf`); push-run `33972942792` + PR-run `33972944685`: **6/6 gröna** + GitGuardian ✔. Kvar: Human markerar `build-test` required på `main` efter merge (HD-004) |
| 5 | ~~T-005~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | strikt validator + 11 negativa fixturer + dubblett-avvisning + T-006-ops accepterade; katalogen orörd (13/13); P-5 identisk mot `origin/main`; TZ-loop 42/42 × 5 |
| 6 | ~~T-006~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | geo.ts (EU/EEA/INTERREG_OKS/EUROSTARS-37/HE_ASSOCIATED-23/ANY), boolesk eq, countIn/includesAny, implicit geo-regel, unknownSoftRules, tvåspråkig recommendation; P-1..P-5 gröna; Formkök-probe = 9/3/1/0 exakt som korrigerad spec; TZ × 5 grön |
| 7 | ~~T-007~~ → **REVIEW** (Q6-underpunkt öppen) | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | D-8 fixad (opens 2026-10-12, TODO-test ersatt med riktiga assertioner), D-9 (1–10 M€), D-10 (fundingRate 0.6 + NO-not), D-11-split (affarsutvecklingscheckar → vgr-digitaliseringscheck + vgr-internationaliseringscheck, 13→14, Stockholm-fakta borta, **ingen Göteborg-exklusion kodad** — Q6 öppen), 1b-label "Max 10", 1c-åldersregel (gte 2016 + caveat), TRL 5→6 lämnat som Human-val; nytt fynd D-12 (region ej maskinellt prövbart); svit 49/0/0 × 5 TZ; Formkök = 11/2/1/0 |
| 8 | ~~T-012~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | 4 döda poster borta (serverts re-export + options, fmt lang-param, void lang, cli dummy company → computeUrgency direkt); index.ts-exportyta orörd; svit 49/0/0 |
| 9 | ~~T-011~~ → **REVIEW** | Arena impl. (Human direction, dep-undantag loggat) | `arena/01a071b9-salesos-grants` | D-3/D-6 stängda (README-kontrakt = validator = DATA-MODEL); VS Code-påstående 127.0.0.1:3100 → 0.0.0.0:3100 (verkligheten); roadmap-bullets → T-014…T-019 |
| 6 | T-006 (Codex) / T-007 | Codex / OpenCode | — | T-006 startbar efter PR #3-merge: bindande spec klar, validator tar de nya op:en. T-007 väntar även på HD-005 Q6 |
| 6 | T-006 (Codex) / T-007 | Codex / OpenCode | — | binding specs in TASKS.md; never concurrent with T-005; T-007 waits on HD-005 Q6 only for the exclusion encoding |

## 2026-09-05 (incident) — Arena: unreviewed pushes to `main` by an unregistered actor (BL-011 / HD-010)

| Item | Value |
|---|---|
| `origin/main` | `19cbd02` ← `32acea7` ← `75ea1c2`. Both new commits by `Arena Agent <agent@arena.local>` — **not this agent**, unsigned, no GitHub user; only `GuyverX2` has push rights |
| `32acea7` | `scripts/deploy-sidecar.sh` + systemd unit: claims localhost-only, **actually binds `0.0.0.0:3100`** (verified by running it). Pins `75ea1c2` incl. R-1/2/3/6/10 |
| `19cbd02` | `.vscode/` tooling + README section repeating the false `127.0.0.1` claim. Harmless otherwise |
| Action taken by Arena | BL-011 + HD-010 recorded; **T-013 revert commit prepared and verified** (tip of `arena/01a06e74-salesos-grants`, which is rebased onto `19cbd02`); **PR #1** https://github.com/GuyverX2/salesos-grants/pull/1 opened for Human merge |
| **Merges frozen** | until HD-010 answered (who is the pusher; PR-only protection enabled) |
| Tasks | 13 defined · 3 READY (T-002, T-003, T-008 — may be *implemented* on task branches, not merged) · 1 REVIEW (T-013) · 1 DONE · 8 BLOCKED |
| Still pending Human | **HD-010 (critical)**, HD-002, HD-005, HD-006, HD-007, HD-008 |

### For the Human — status of the four steps

| # | Step | Status |
|---|---|---|
| 1 | Identify `agent@arena.local` | **Answered:** another agent tool the Human runs locally. Re-route it to `TASKS.md` (pending confirmation). |
| 2 | Branch protection on `main` | **Human enabling now.** Arena verifies `protected=true` via API before lifting the merge freeze. |
| 3 | Merge PR #1 (governance + revert) | **Human merges personally** (gate kept). CI green on 18/20 + GitGuardian. |
| 4 | Answer HD-010 | Q1/Q2/Q4 answered in-session; Q3 default accepted. |

## 2026-09-05 (earlier) — Arena, HD-009 decided; branch rebased onto new `main`

| Item | Value |
|---|---|
| Branch | `arena/01a06e74-salesos-grants`, **rebased onto `origin/main` = `75ea1c2`** (fast-forward-able; delta vs `main` = governance files only) |
| Decided | HD-009: force-push tooling retired; rebase; keep Node `>= 20.11` |
| Tasks | 12 defined · **3 READY** (T-002, T-003, T-008) · 1 DONE (T-001) · 8 BLOCKED |
| Blockers | 6 open · 4 closed (BL-001, BL-004, BL-006, BL-010) |
| Still pending Human | HD-002, **HD-005 (gates T-006/T-007)**, HD-006, HD-007, HD-008 |
| Build base for all new task branches | `origin/main` @ `75ea1c2` (or this branch's tip) — **never** `7141a6e` |

### Routing (OpenClaw, next session)

| Order | Task | Owner | Branch from `main` | Notes |
|---|---|---|---|---|
| 1 | T-002 TZ-safe deadlines + `node:test` harness | OpenCode | `task/T-002-tz-safe-deadlines` | Arena review. Uses `fileURLToPath` (already on `main`) — keep it. |
| 1 ∥ | T-008 PII redaction + synthetic fixture | OpenCode | `task/T-008-pii-redaction` | Introduces `data/companies/example-sme.json`; T-002's new test files must load *that*, not `formkok` — agree the filename before both start. |
| 2 | T-003 Node policy + `prepare` | OpenCode | `task/T-003-node-policy` | after T-002 merges (shared `package.json`) |
| 3 | T-004 amend CI | OpenCode | `task/T-004-ci` | after T-002 + T-003; then Human enables protection (HD-004) |
| 4 | T-005 validator | OpenCode | — | after T-002; agree new op names with Arena (BL-009) |
| 5 | T-006 (Codex) / T-007 | Codex / OpenCode | — | need HD-005; never concurrent with T-005 |

## 2026-09-05 (later) — Arena, Human decisions recorded; first tasks READY

| Item | Value |
|---|---|
| Branch / HEAD | `arena/01a06e74-salesos-grants` @ `4ca4d10` + this commit (pushed) |
| Decided | HD-000 (governance accepted), HD-001 (redact + synthetic fixture), HD-003 (Node `>= 20.11`), HD-004 (protection after T-004) |
| Tasks | 12 defined · **2 READY** (T-002, T-008) · 1 DONE (T-001) · 9 BLOCKED (T-003 re-blocked by HD-009) |
| Blockers | 7 open (incl. **BL-010: `main` history rewritten**) · 3 closed (BL-001, BL-004, BL-006) |
| Still pending Human | **HD-009 (urgent: `main` force-rewritten; rebase vs merge; Node 18 CI vs HD-003)**, HD-002, HD-005, HD-006, HD-007, HD-008 |
| `origin/main` | `75ea1c2` (root commit; = `7141a6e` tree + `.github/workflows/ci.yml` Node 18/20 + `fileURLToPath` test fix). CI on it: green (no TZ matrix, so BL-002 is masked) |

### ~~⚠️ Before anything else: HD-009~~ — resolved, see latest entry

### Routing instruction for OpenClaw (next session)

| Order | Task | Owner | Branch | Notes |
|---|---|---|---|---|
| 1 | T-002 TZ-safe deadlines + `node:test` harness | OpenCode | `task/T-002-tz-safe-deadlines` | unblocks T-005; review by Arena |
| 1 (parallel) | T-008 PII redaction + synthetic fixture | OpenCode | `task/T-008-pii-redaction` | disjoint files from T-002 except tests that read the fixture — coordinate: T-008 introduces the synthetic fixture, T-002 must not hard-code `formkok` in new test files |
| 2 | T-003 Node policy + `prepare` | OpenCode | `task/T-003-node-policy` | **after HD-009** and after T-002 merges (both edit `package.json`) |
| 3 | T-004 amend CI | OpenCode | `task/T-004-ci` | after HD-009, T-002, T-003; then Human flips protection (HD-004) |
| 4 | T-005 validator | OpenCode | — | after T-002 |
| 5 | T-006 engine (Codex) / T-007 data | Codex / OpenCode | — | need HD-005 first; never concurrent with T-005 (BL-009) |

## 2026-09-05 — Arena, governance bootstrap (T-001)

| Item | Value |
|---|---|
| Branch / HEAD audited | `arena/01a06e74-salesos-grants` @ `7141a6e` (= `main`) |
| Build | `npm ci && npm run build` ✅ (Node 22.22.3) |
| Tests | `node test/smoke.test.mjs` ✅ under `TZ=UTC`, `TZ=Europe/Stockholm` · ❌ under `TZ=Pacific/Auckland`, `TZ=Etc/GMT-14` (BL-002) |
| CI | none |
| Open PRs / issues | none |
| Governance | created this session: `AGENTS.md`, `TASKS.md`, `BLOCKERS.md`, `HUMAN-DECISIONS.md`, `docs/STATUS.md`, `docs/ai-development/MULTI_AGENT_WORKFLOW.md`, `.cursor/EXECUTION_STATUS.md`, audit record |
| Tasks | 12 defined · 0 READY · 1 REVIEW (T-001) · 11 BLOCKED |
| Blockers | 9 open (`BLOCKERS.md`) |
| Human decisions pending | HD-000 … HD-008 (`HUMAN-DECISIONS.md`) |

### What flips to READY once the Human answers

| Decision | Unblocks |
|---|---|
| HD-000 (ack) + HD-003 (Node policy) | **T-002** (TZ-safe deadlines + test harness), **T-003** |
| HD-001 | T-008 |
| HD-006 | T-009 |
| T-002 done | T-005 |
| HD-005 + T-005 done | T-006 (Codex), T-007 |

### Product state in one paragraph

Seeded prototype (v0.1.0): 13-grant bilingual catalog, rule engine, urgency, markdown draft
generator; library + HTTP + CLI over one core; zero runtime deps; smoke-tested. Known
correctness defects that reach customers: boolean rules never evaluate (R-1), geography ignored
(R-2), presence-only `exists` rules (R-3), TZ-dependent deadline math (R-10). Known content
issues: Eurostars deadline text (D-1), deadlines only in prose (D-2), customer PII shipped in
package (D-5). Full evidence: `docs/ai-development/audits/2026-09-05-arena-audit-01.md`.

### Next session (OpenClaw)

1. Check `HUMAN-DECISIONS.md` for outcomes; flip gated tasks per the table above.
2. If T-002 is READY: create worktree `task/T-002-tz-safe-deadlines`, assign OpenCode, copy the
   T-002 acceptance criteria into `.cursor/EXECUTION_STATUS.md`.
3. Do **not** start T-005 and T-006 in parallel (BL-009).
