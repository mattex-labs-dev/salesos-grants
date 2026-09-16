# HD-014 Reservations — DECIDED (B) — 2026-09-16

> Based on Lane Registry rules (migration reservation / feature flag activation) and design doc `salesos-host-contract.v1.md`.

## Reserved (before any implementation)
- Feature flags: `SALESOS_GRANTS_*_ENABLED` — OFF by default. Note: no feature-flag infrastructure exists in repo today (see archive docs); must be reserved/created before any live activation.
- Migration reservation: `RESERVE IF DB MIGRATION` — only if DB adapter (e.g., Postgres) is confirmed needed. No migrations created yet.
- Runtime/host reservation: `INFRA-TARGET-HOST-VERIFY-001` must pass (target WSL2 host, gateway, systemd, providers, smoke) before any production runtime dependency.
- Contract/branch reservation: All work on task branch (`arena/01a0a9fb-salesos-grants` or task-specific); no direct `main` merge; PR-approved review required.

## Not reserved / not started
- No product domain code written.
- No database schema changes.
- No webhook target configured.
- No provider/data/residency choices made.
- No `data/grants/` modifications.

## Control
- Source of truth: repo-local docs (`STATUS.md`, `HD-014-status-v1.md`, this file) outrank matrix for implementation truth.
- Dependency: `INFRA-TARGET-HOST-VERIFY-001` must complete before any live wiring.
