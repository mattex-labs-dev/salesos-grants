# Technical debt — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-17

Only debt that **creates bugs, slows development, reduces reliability or increases risk**
is recorded. Cosmetic debt is not listed; it loses to product value by definition.

## 1. Zero observability surface beyond the new error log *(medium, improving)*

- **What:** the HTTP service had no logging at all until 2026-09-11; only `/health` exposed
  counts. Runtime-state corruption surfaced as a 500 body and vanished afterwards.
- **Cost:** a production incident could not be reconstructed.
- **Status:** paid — 5xx-only structured JSON lines on `stderr` (T-040), `x-request-id` on every
  response (T-041) and per-route latency metrics (`GET /v1/metrics`, T-046).
- **Remaining:** no dependency-health detail beyond `/health` (`runtimeState`/`catalogState`),
  and no metrics persistence/histograms across restarts.

## 2. `data/runtime` is a local file store, not an integration *(design debt, accepted)*

- **What:** profiles, applications and webhooks live in a locked JSON file
  (`src/persist.ts`), which is explicitly **not** the SalesOS/CRM system of record.
- **Cost:** no multi-instance deployment, no querying, no audit trail beyond a single `.bak`.
- **Why accepted:** deliberate — a file store keeps the module dependency-free, and HD-014 option B
  keeps SalesOS as the system of record.
- **Updated 2026-09-17 (T-051):** HD-014 is DECIDED, and the host-facing path no longer goes
  through this file at all — `src/host/adapter.ts` is stateless and takes host-owned rows, so the
  risk of the file store leaking into an integration is now bounded by the host-mode guards
  (`SALESOS_GRANTS_RUNTIME_WRITES_ENABLED`, default OFF) rather than by convention. The store
  itself is unchanged and still demo-only; replacing it remains a host-side decision, not a task in
  this repository.

## 3. Catalog reload without a restart *(resolved — T-045, 2026-09-11)*

- **What (before):** `createServer` captured `loadGrants()` once; an operator correcting
  `checkedOn` had to restart the sidecar.
- **Resolution:** `catalogSignature()` (name + mtime + size, no reads) is checked per request
  behind a `SALESOS_GRANTS_CATALOG_REFRESH_MS` throttle (default 2000 ms, `0` pins to boot). A
  reload that fails validation keeps the last good catalog and only degrades `catalogState` in
  `/health`, so a bad edit can never take a running instance down.

## 4. Dead or undocumented exports *(resolved — 2026-09-12)*

- **What (before):** `src/api/server.ts` re-exported `matchGrants as matchGrantAll` (no reference
  anywhere); `src/persist.ts` and `src/engine/outcomes.ts` exported an `EMPTY` constant that was
  never part of the documented `lib/index.js` surface and never imported by anything.
- **Cost:** a future agent might mistake them for intended public API and build on them.
- **Resolution:** the three dead exports were removed (the internal `EMPTY` constants that
  `persist.ts` actually uses are untouched). The documented surface — `package.json` `main`/
  `types` (`lib/index.js`), which never exported these — is byte-for-byte unchanged.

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
  (UTC, Europe/Stockholm, Pacific/Auckland, America/New_York) — 200/200 green on 2026-09-12.

## Explicitly **not** debt

- The zero-runtime-dependency rule: it is the reason the module can be vendored anywhere.
- Bilingual `{ sv, en }` content: duplication by design, not an abstraction failure.
- Deterministic "agents" (no LLM runtime): deliberate; the brief warns against agents where a
  deterministic workflow is more reliable.

## T-032b limitation — no DNS pinning (accepted, 2026-09-17)

The outbound-webhook IP policy (`src/engine/webhook-policy.ts`) resolves the host and then lets
`fetch()` resolve it again when it connects. A DNS-rebinding target could therefore pass the check
and connect to a different address; `fetch()` exposes no portable lookup hook, so pinning the
resolved address is not implemented. The window is narrow (single short-lived send per hook, both
checks seconds apart) and the policy is off by default; it is recorded here as a known limitation
of T-032b rather than claimed as fully mitigated. Revisit if Node gains a stable per-request
dispatcher/lookup option (Undici `dispatcher` with a pinned lookup is the likely route).

## T-052 debt — `style-src 'unsafe-inline'` in the console (accepted, 2026-09-18)

The response policy shipped in T-052 cannot drop `'unsafe-inline'` from `style-src`: `web/app.js`
sets 19 inline `style` attributes and `web/index.html` carries one inline `<style>` block. Scripts
get no such exemption (`script-src 'self'`, no `unsafe-eval`, no inline `<script>` anywhere), so the
residual risk is CSS-level only. The honest fix is to move those attributes into classes in
`web/styles.css` and delete the inline block, after which the directive becomes
`style-src 'self' https://fonts.googleapis.com`. Recorded as a follow-up in
`docs/integration/T-052.md` §7 instead of silently loosening the policy.

## T-053 debt — one shared deployment key, held by the browser (accepted, 2026-09-18)

The console can now present `SALESOS_GRANTS_API_KEY`, which means the shared secret lives in the
browser (tab storage by default, device storage with consent) for as long as the operator uses the
console. The tradeoffs, stated rather than implied: the key is bearer-only (no per-user identity,
no audit trail of *who* did a write, no revocation short of rotating it for everyone), and a
compromised browser profile exposes it. The mitigations that exist: header-only transport (never a
URL), same-origin `connect-src`, and a CSP with `script-src 'self'` and no inline/eval, so the XSS
surface for stealing it is small. The honest fix is real authentication (per-user session, audit,
revocation) — an HD-014/platform decision that this slice deliberately did not invent.
