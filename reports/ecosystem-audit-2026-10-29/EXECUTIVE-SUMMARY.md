# EXECUTIVE SUMMARY — MATTEX ecosystem audit, 2026-10-29

## 1. What was asked vs. what was possible

The task was a full-ecosystem audit: 14 named repositories, four environments (MATTEX, ZBOOK, HEL1, local `/repos`), all PRs and branches, then a production roadmap.

**What this session could actually reach:** one repository and zero infrastructure nodes.

- GitHub identity `Mattex-lab` has an installation token scoped to **`mattex-labs-dev/salesos-grants` only**.
- `mattex-labs-dev/salesos`, `nova-prospecting`, `marketing-ai`, `salesos-media-studio`, `salesos-rights`, `PropertyX`, `LegalOS`, `agent-infra`, `agent-console`, `mattex-dev-broker`, `synkrisis-core`, `synkrisis-web` all return **HTTP 403 — they exist, this identity cannot read them**.
- `MATTEX-SUITE` and `nova-release-v1.5` return **404** under both owners — identity unconfirmed.
- No `/repos` directory exists; there is no SSH/Tailscale route to MATTEX, ZBOOK or HEL1; no Docker runtime.

**Therefore:** this audit is a **rigorous single-repository audit plus an explicit, evidence-backed statement of what could not be assessed.** It does not pretend to be an ecosystem audit. Every ecosystem-level claim is tagged `BLOCKED` or `NOT ASSESSED`. That honesty is itself a deliverable: it prevents a future reader from mistaking a green `salesos-grants` report for a green SalesOS.

**Critically:** the master prompt's flagship requirement — *do not infer production safety from isolated PostgreSQL tests; PR #72 needs durable stale-writer protection, real failover, authorization boundaries, migrations, production-equivalent DB roles, rollback and independent review; NO-GO until every gate has evidence* — **has not been performed**, because PR #72 lives in the 403 repository. That gate remains **NO-GO**. It is the single largest hole in this assessment.

## 2. What the one auditable product looks like

`salesos-grants` (`@salesos/grants@0.3.0`) is a **genuinely well-engineered** TypeScript service: 8 085 LOC, zero runtime dependencies, strict compiler settings, a generated OpenAPI spec with bidirectional drift tests, a fail-closed public-exposure guard, a tested encrypted snapshot primitive, and **348 tests that pass independently** in this sandbox across three timezones with 95 % line coverage.

That last point matters: I did not read the CI badge — I ran the suite, in three timezones, plus the security-critical subsets, plus a live server, and observed the fail-closed guard actually refuse to start.

**The remaining work is almost entirely operations and verification, not features.** There is no missing core workflow. There is a missing backup.

## 3. The five findings that matter

### F1 — No recoverable backup of customer data (P0, FAILED)
A backup timer failed on 2026-10-23 and, more damningly, **earlier "successful" runs produced 118-byte archives containing only the `runtime/` directory and zero state files — and reported PASS.** No restore of *populated* data has ever been demonstrated. The product's only durable asset is that runtime state.
*Small mercy:* HEL1's runtime is currently empty (0 companies, 0 applications, verified in issue #3), so nothing has been lost yet. **Fix recovery before enabling writes.**

### F2 — Nothing alerts when backup fails (P0, FAILED)
The failure was silent for days. The repository contains no alerting configuration. Without F2 fixed, F1 will silently recur even after repair.

### F3 — Key escrow absent means unrecoverable-by-design (P0, FAILED)
Snapshots use AES-256-GCM with a 32-byte key file. The repo's own documentation says escrow is "mandatory before production adoption". It does not exist. **Lose the key, lose everything.**

### F4 — Merge gate does not exist (P1, BLOCKED)
PR #11 was merged **91 seconds after its CI run failed**, and `main` stayed red for 24 minutes. Branch protection is unverifiable (`403`) and the six `build-test (node, tz)` contexts are not provably required. Separately, the self-hosted runner executing PR code (`grants-zbook-isolated-02`) has unverified isolation, and `ci.yml` triggers on **every push to every branch** — an avoidable supply-chain exposure.

### F5 — Documentation is trustworthy in style but stale in fact (P2)
The governance here is unusually good (task registry, blocker register, decision register, per-document status index, explicit "what this does not prove" sections). But `BLOCKERS.md`, `TASKS.md`, `docs/STATUS.md` and `scripts/ci-local.sh` all still assert that no hosted CI run exists, while **five six-job green runs on a real runner happened on 2026-10-28/29**. BL-014's unblock condition is half met and the register doesn't know. Stale registers are how agents do wasted work.

## 4. Verdicts

| Target | Verdict |
|---|---|
| `salesos-grants` → production with customer data | **NO-GO** |
| `salesos-grants` → restricted internal pilot, synthetic/empty runtime | **CONDITIONAL GO** |
| `salesos` (Core) incl. PR #72 | **NOT ASSESSED — NO-GO stands by default** |
| 12 other repositories | **NOT ASSESSED** |
| Ecosystem overall | **CANNOT BE DETERMINED in this session** |

## 5. The path to GO

**9–13.5 engineering days**, three parallel tracks, **zero new features**:

```
Track A (critical path, serial)   G-T04 → G-T05 → G-T06 → G-T10   3.5–5.0 ED
Track B (parallel)                G-T08 → G-T09                   2.5–4.5 ED
Track C (parallel, privileged)    G-T03 + G-T01/G-T02            0.7–1.1 ED
Then                              M4 RC → M5 rollout              2.4–3.1 ED
```

The dominant uncertainty is **human availability** (HEL1 window, admin identity, two-custodian key escrow), not engineering capacity.

## 6. What I recommend you do first

1. **Grant repository access** to an installation that can read the other 14 repositories. Without it, every ecosystem question — including PR #72 — stays unanswerable, and the ecosystem roadmap cannot be written.
2. **Approve `G-T04`→`G-T06` immediately.** It is the critical path, it needs no production access, and it is the only thing standing between a good codebase and a defensible production system.
3. **Do not enable `runtimeWrites` on HEL1** until F1/F2/F3 are green. Today the runtime is empty, so that line is safe to hold; crossing it converts an unproven backup into a live data-loss exposure.
4. **Treat PR #12 as deliberately parked.** Its author's own "NOT READY FOR PRODUCTION" is correct — unverified eligibility rules would produce wrong funding advice, which is a product-integrity failure, not a bug.

## 7. Scope confidence statement

| Deliverable | Confidence |
|---|---|
| `salesos-grants` technical audit | **HIGH** — executed, reproduced, cross-checked against CI and git history |
| `salesos-grants` production verdict | **HIGH** — blockers are observed failures, not inferences |
| Branch/PR analysis for this repo | **HIGH** |
| Infrastructure analysis | **LOW** — no node access; based on quoted issue evidence marked `REPORTED` |
| Ecosystem inventory and readiness | **VERY LOW** — 1 of 15 repositories readable |
| PR #72 / SalesOS Core assessment | **NONE — NOT PERFORMED** (403) |

Detailed limitations: `AUDIT-SCOPE-LIMITATIONS.md`. Evidence: `EVIDENCE-INDEX.md`. Independent review of this audit: `INDEPENDENT-VERIFICATION.md`.
