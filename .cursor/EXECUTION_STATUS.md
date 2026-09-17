# EXECUTION_STATUS — active session scratchpad

_Overwritten by the active implementation owner. Canonical history lives in
`docs/STATUS.md` and `TASKS.md`._

## Session

| Field | Value |
|---|---|
| Date | 2026-09-17 |
| Agent | Arena.ai Agent Mode (HD-014 lane: host adapter contract + capability flags) |
| Branch | `arena/01a0acb2-salesos-grants` (fixed session branch) |
| Base SHA | `18864cfa7d24761503ffe5c7c00689d6ce10bd46` (`main` = `origin/main`, "docs: HD-014 DECIDED (B)") |
| Active task | **T-051** (implementation complete → `REVIEW`, Human merge review) |
| Working tree at start | clean |
| Environment constraint | Only `GuyverX2/salesos-grants` is reachable (one repo, one checkout, no other worktrees). The `salesos` Wave 2 / PR #322 and `property-ai` lanes in the ecosystem brief cannot be inspected from here — recorded, not worked around. |

## Why T-051 (lane selection, evidence-based)

1. The last commit `18864cf` is the matrix review **and** the HD-014 decision: the Human chose
   **option B** (open, scope from `docs/design/salesos-host-contract.v1.md`).
2. `docs/HD-014-reservations-v1.md` lists what must exist before any implementation: the
   `SALESOS_GRANTS_*_ENABLED` flags (OFF) — and states that **no flag infrastructure exists**.
3. The decided design doc §9 names the next task: *"SalesOS host adapter boundary — add a small
   adapter interface and tests around stateless `CompanyProfile` input"*, with the constraint that
   it must add no CRM credentials, no private-data transmission and no default live dispatch.
4. Everything else in the queue needs the host (`INFRA-TARGET-HOST-VERIFY-001`), a GitHub admin
   (BL-014/BL-003), or a fresh primary source. So the reserved, contract-first step is the next
   executable lane — and it is executable without the host, a migration or another repository.

## Completed this session

### T-051 — host adapter boundary + capability flags (P2)

- `src/capabilities.ts` — the reserved flag mechanism and the only one in the repo:
  `SALESOS_GRANTS_HOST_ADAPTER_ENABLED`, `…RUNTIME_WRITES_ENABLED`, `…LIVE_DISPATCH_ENABLED`,
  all **OFF**; strict parsing (`1/true/yes`; empty/`0`/`false`/unrecognised stay off);
  `CapabilityDisabledError` (`CAPABILITY_DISABLED`, 403) naming the exact variable;
  `invalidCapabilityValues()` for observability.
- `src/host/contract.ts` — `salesos-grants.host-adapter` v1.0.0: six operations, data boundary
  (inbound/outbound/never-crosses), guarantees, rejected patterns, error codes, deterministic
  SHA-256 digest over a canonical serialisation (no timestamps/counts), and a
  `major.minor.patch` compatibility rule (`checkContractVersion` / `assertContractCompatible`).
- `src/host/adapter.ts` — stateless `SalesOSGrantEnginePort`: `match`, `draft`, `reminders`,
  `completeness`, `aid`, `strategy`. Never reads `data/runtime/state.json`, never writes, never
  infers a missing fact; host-owned `applications`/`weights` are passed in.
- `src/profile.ts` — `requireProfileIdentity()` shared by the HTTP boundary and the adapter so the
  identity/shape rule exists once.
- `src/api/server.ts` — `GET /v1/contract`; `/health` capability reporting; host-mode guards
  (403 on the local demo write surface and on real dispatch unless explicitly enabled); typed
  errors now surface `code`/`capability`/`envVar` (legacy `{ error }` responses unchanged).
- `src/cli.ts` — `host-contract [--verify] [--json]`, documented in `--help`.
- `src/index.ts` — additive exports of the whole host-integration surface.

## Verification

- `npm ci` clean; `tsc -p tsconfig.json` clean; `git diff --check` clean.
- `npm test` **240 pass / 0 fail / 0 todo** under TZ `UTC`, `Europe/Stockholm`,
  `Pacific/Auckland`, `America/New_York` (213 baseline, **+27** new: contract 7, capabilities 9,
  adapter 10, CLI 1).
- Mutation checks: removing the host-mode write guard fails 3 tests; making any non-empty flag
  value enable fails 5 tests.
- Live probe, standalone (`127.0.0.1:3111`): `/` + `app.js` 200, `/health` 200
  (`hostMode:false`), `/v1/stats` 22 grants, `POST /v1/match` 22 matches + 3 follow-up questions,
  `/v1/orchestrate` 200, `/v1/freshness` 200, `/v1/contract` 200, `?days=abc` 400, company write 201.
- Live probe, host mode: writes + real dispatch 403 with `CAPABILITY_DISABLED` and the variable
  name; preview 200; match 200.
- No `data/grants/**` change, no schema change, no migration, no secrets.

## Next

- Human: merge review for T-051 (`docs/integration/T-051.md` has the merge order and post-merge
  checks).
- Other lane: `INFRA-TARGET-HOST-VERIFY-001` — until it passes, T-014 (host persistence/channel)
  and T-032 (webhook DNS/IP policy) stay gated, and no module-side work can unblock them.
- Register note: `T-050` is `IN_PROGRESS` in `TASKS.md` while its files are already at HEAD and its
  branch is not on `origin` — the owner/OpenClaw should reconcile that row. Arena did not touch it.
