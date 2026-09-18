# HD-014 Reservations — DECIDED (B) — 2026-09-16

> Based on Lane Registry rules (migration reservation / feature flag activation) and design doc `salesos-host-contract.v1.md`.

## Reserved (before any implementation)
- Feature flags: `SALESOS_GRANTS_*_ENABLED` — OFF by default. **Created 2026-09-17 (T-051):**
  `src/capabilities.ts` is now the single flag mechanism. Implemented names and defaults:
  `SALESOS_GRANTS_HOST_ADAPTER_ENABLED` (off), `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED` (off),
  `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED` (off). Parsing is strict (`1/true/yes` enable; empty,
  `0/false/no` and unrecognised values stay off), a disabled path fails with
  `CAPABILITY_DISABLED` + the exact variable name, and `/health` reports the effective state plus
  any invalid value. New flags must be added here and in `docs/design/salesos-host-adapter.v1.md`
  — do not invent a second mechanism.
- Migration reservation: `RESERVE IF DB MIGRATION` — only if DB adapter (e.g., Postgres) is confirmed needed. No migrations created yet.
- Host name (Human, 2026-09-18): **`grants.salesos.se`** (HD-017) — the name is known; the
  infra-side verification below is not.
- Runtime/host reservation: `INFRA-TARGET-HOST-VERIFY-001` must pass (target WSL2 host, gateway, systemd, providers, smoke) before any production runtime dependency.
- Contract/branch reservation: All work on task branch (`arena/01a0a9fb-salesos-grants` or task-specific); no direct `main` merge; PR-approved review required.

## Not reserved / not started
- No product domain code written (the adapter port is a boundary, not domain logic).
- No database schema changes — the migration reservation is still unused.
- No webhook target configured.
- No provider/data/residency choices made.
- No `data/grants/` modifications.
- No live host wiring of any kind.

## Progress against the precondition sequence (updated 2026-09-17)
1. `INFRA-TARGET-HOST-VERIFY-001` (agent-infra) — **not done**, other lane.
2. Reserve migrations/flags — **flags done (T-051)**; migration still reserved/unused.
3. Contract-first adapter + tests — **done (T-051)**: `src/host/contract.ts`,
   `src/host/adapter.ts`, `docs/design/salesos-host-adapter.v1.md`, 27 tests, live probe.
4. PR-approved review, then any live wiring — **pending** (branch
   `arena/01a0acb2-salesos-grants`, Human merge review).

## Control
- Source of truth: repo-local docs (`STATUS.md`, `HD-014-status-v1.md`, this file) outrank matrix for implementation truth.
- Dependency: `INFRA-TARGET-HOST-VERIFY-001` must complete before any live wiring.
