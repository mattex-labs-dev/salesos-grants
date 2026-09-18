# HD-014 — Status / Decision note (v1, 2026-09-16)

> Source of proposal: `docs/design/salesos-host-contract.v1.md` (reviewed 2026-09-11; status: UP TO DATE / current proposal / input to open HD-014)
> Author of this note: agent session `arena/01a0a9fb-salesos-grants` (matrix review 2026-09-16)

## Status
- **DECIDED** (2026-09-16) — Human selected option B (open with scope from existing proposal). Scope taken directly from `docs/design/salesos-host-contract.v1.md`: how `salesos-grants` connects to real SalesOS host / CRM / DB / webhook / customer-data flow. No new domain names, vendors, or production wiring invented.
- **Status:** OPEN with explicit scope — **first implementation step done (T-051, 2026-09-17): the
  reserved capability flags now exist and the contract-first host adapter boundary is implemented
  and tested** (`docs/design/salesos-host-adapter.v1.md`). Live wiring is still NOT started:
  `INFRA-TARGET-HOST-VERIFY-001` and a PR-approved review must complete first.
- **Reservations required before start:** feature flags (`SALESOS_GRANTS_*_ENABLED`) OFF by default; migration reservation if DB adapter needed; feature-flag infrastructure not yet present in repo (see archive docs) — must be reserved/created before implementation.
- **Precondition sequence:** `INFRA-TARGET-HOST-VERIFY-001` (agent-infra) → reserve migrations/flags → PR-approved review → then any live wiring.
- **2026-09-18 — partly answered by the Human:** the target host is **`grants.salesos.se`** (HD-017).
  That settles *where* the service is reached (public hostname, TLS terminated in front of the
  process) and it allowed the code-side work in T-052 (response policy, public-origin config, and a
  remote-crash fix). It does **not** answer HD-014's persistence/credentials/live-dispatch questions,
  and the infra-side verification (DNS, certificate, proxy, firewall) is still agent-infra's lane.
- **Control rule:** No direct merge to `main`; all work stays on task branch; no product domain logic moved into infra; no shared domain DB.
- **Evidence:** design doc dated 2026-09-07, reviewed 2026-09-11 (`UP TO DATE` / `current proposal`). No code/data changes made for this decision — only documentation update in `STATUS.md` and this note.

## Current proposal content (from design doc — NOT a decision)
- Scope: how `salesos-grants` connects to a real SalesOS host / CRM / database / webhook target / customer-data flow.
- Key boundaries (per design):
  - No database table or external CRM write until decided.
  - No background worker; no production webhook target; no secret storage.
  - `SALESOS_GRANTS_CORS_ORIGIN` locked to SalesOS origin if proxy ever reaches sidecar.
  - Runtime state (`data/runtime/state.json`) remains demo-only / gitignored.
  - `data/grants/` (catalog) stays standalone, human-governed.
- Related tasks gated: T-032 (DNS-resolved IP/webhook security), T-014 (host/CRM persistence/channel), T-018.

## Evidence (no invention)
- `docs/design/salesos-host-contract.v1.md` — exists, dated 2026-09-07, reviewed 2026-09-11.
- `docs/STATUS.md` — no grant facts changed; no `data/grants/**` edit since PR #14.
- `npm test` — 212 / 0 / 0; `npm ci` clean.
- Drive matrix file (1LTFMcXa_9K0zHLxog9vjmMIFqEveuat8) — unchanged since Sep 15.
- Lane Registry / Execution Queue — no new READY task for grants; all other lanes owned.

## Blockers / dependencies (from matrix + repo docs)
- Host environment / DNS / provider access (agent-infra `INFRA-TARGET-HOST-VERIFY-001` must pass first).
- Real email / discovery / fetch / mail smoke for Nova (if grants ever needs live outreach) — `NOVA-P0-HOST-LIVE-001`.
- Legal/commercial approval for production outbound / data-residency (related to Nova and SalesOS contracts).
- DNS-resolved IP blocking / SSRF / idempotency — `T-032` explicitly stays blocked per Human `keep_waiting`.

## What is NOT decided (must not be invented by agent)
- Which host / provider / CRM / DB vendor.
- Whether webhook dispatch should use real external target or internal only.
- Whether `salesos-grants` should write to SalesOS DB or stay standalone sidecar.
- Data-residency / legal-source licensing choices.
- Whether `HD-014` resolves as CLOSED (standalone) or DECIDED (integration path).

## Implementation log
- **2026-09-17 — T-051 (Arena, `arena/01a0acb2-salesos-grants`):** implemented the two reserved
  items that needed no host: the `SALESOS_GRANTS_*_ENABLED` flag mechanism
  (`src/capabilities.ts`, all default OFF, strict and fail-closed) and the stateless host adapter
  contract/port (`src/host/*`, `GET /v1/contract`, `cli host-contract --verify`). Host-mode guards
  refuse local demo writes and real dispatch unless explicitly enabled. No live wiring, no
  migration, no secrets, no `data/grants/**` change; 240 tests green in four timezones. Remaining
  gate: `INFRA-TARGET-HOST-VERIFY-001` + PR review, then T-014/T-032 can be scoped.

## Recommended next operator action
- Human decides: keep blocked (`keep_waiting`) or open (`DECIDED`) with explicit scope.
- If DECIDED: use existing `salesos-host-contract.v1.md` as input; reserve migrations/feature flags (`SALESOS_GRANTS_*_ENABLED`); verify after `INFRA-TARGET-HOST-VERIFY-001`; never merge live wiring before PR-approved review.
- If kept blocked: maintain stable baseline (current state); do not invent backlog work.

## Control / audit
- This note references only existing repo docs (`design/`, `STATUS.md`, `TASKS.md`) and the external matrix file.
- No new `data/grants/` entries.
- No new secrets / credentials / `.env`.
- No cross-repo code edit.
