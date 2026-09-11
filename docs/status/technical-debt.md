# Technical debt — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-11

Only debt that **creates bugs, slows development, reduces reliability or increases risk**
is recorded. Cosmetic debt is not listed; it loses to product value by definition.

## 1. Zero observability surface beyond the new error log *(medium, improving)*

- **What:** the HTTP service had no logging at all until 2026-09-11; only `/health` exposed
  counts. Runtime-state corruption surfaced as a 500 body and vanished afterwards.
- **Cost:** a production incident could not be reconstructed.
- **Status:** partially paid — 5xx-only structured JSON lines on `stderr` (T-040).
- **Remaining:** no request id, no latency metrics, no dependency health detail.

## 2. `data/runtime` is a local file store, not an integration *(design debt, accepted)*

- **What:** profiles, applications and webhooks live in a locked JSON file
  (`src/persist.ts`), which is explicitly **not** the SalesOS/CRM system of record (HD-014).
- **Cost:** no multi-instance deployment, no querying, no audit trail beyond a single `.bak`.
- **Why accepted:** deliberate — the host contract is undecided, and a file store keeps the
  module dependency-free. Revisit only with HD-014.

## 3. Catalog is loaded once at server start *(low, accepted)*

- **What:** `createServer` captures `loadGrants()`; data edits need a restart.
- **Cost:** an operator correcting `checkedOn` must restart the sidecar.
- **Why accepted:** the sidecar is stateless by design today; a reload path only pays off once a
  host mutates data at runtime.

## 4. Dead or undocumented exports *(low)*

- `src/api/server.ts`: `export { matchGrants as matchGrantAll }` — no reference anywhere.
- `src/persist.ts` and `src/engine/outcomes.ts`: `EMPTY` constants exported, unused internally.
- **Cost:** a future agent may mistake them for intended public API and build on them.
- **Why not removed yet:** deep imports (`@salesos/grants/lib/api/server`) are technically
  possible even though `lib/index.js` is the documented surface; removal belongs in a
  deliberate breaking-change window.

## 5. Branding package and shipped console have drifted *(low, decision-gated)*

- **What:** `branding/BRAND_GUIDE.md` + `tokens/brand-tokens.json` describe ink/graphite +
  `#FFC857`; `web/styles.css` ships pine `#16382c` / gold `#c4a35a`. `UI_IMPLEMENTATION.md`
  assumes platform components (AppShell, PermissionGate) that this repo does not contain.
- **Cost:** two sources of truth for "what the product looks like"; restyling later is churn.
- **Gate:** D-04 + HD-014 (host shell).

## 6. Historical instruction documents that still read like current plans *(mitigated)*

- **What:** `docs/design/*` contains plans whose IDs were remapped (T-021 → T-029) or whose
  recommendations were rejected (HD-012 note-only path).
- **Cost:** an agent following them would re-litigate settled decisions.
- **Mitigation:** every one of them now carries a status banner, and
  `docs/status/documentation-status.md` classifies all of them. `docs/README.md` states that
  code and tests beat documentation.

## 7. Timezone sensitivity is a permanent testing tax *(mitigated, keep paying it)*

- **What:** deadline maths must be identical in any process timezone (R-10/T-002).
- **Cost:** every change must be verified in at least three zones.
- **Mitigation:** fixed `now` injection in tests, four-zone verification before claiming DONE
  (UTC, Europe/Stockholm, Pacific/Auckland, America/New_York) — 161/161 green on 2026-09-11.

## Explicitly **not** debt

- The zero-runtime-dependency rule: it is the reason the module can be vendored anywhere.
- Bilingual `{ sv, en }` content: duplication by design, not an abstraction failure.
- Deterministic "agents" (no LLM runtime): deliberate; the brief warns against agents where a
  deterministic workflow is more reliable.
