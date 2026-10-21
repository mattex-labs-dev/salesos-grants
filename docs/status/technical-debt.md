# Technical debt — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-11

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
- **Why accepted (Human, 2026-10-10):** HD-014 chose a restricted, standalone, single-sidecar deployment with the existing JSON store on a persistent volume. No DB/CRM integration is in scope. This is not a multi-instance store and has no off-host backup by itself.
- **Boundary:** `src/host/adapter.ts` remains stateless and dormant behind `SALESOS_GRANTS_HOST_ADAPTER_ENABLED` (default OFF). Host-mode guards (`SALESOS_GRANTS_RUNTIME_WRITES_ENABLED`) apply only when host mode is enabled; in standalone mode, writes are allowed to a caller with the shared API key. Treat runtime files as sensitive and require operator-managed, tested off-host backups before storing real operational data.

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

## ~~T-032b limitation — no DNS pinning~~ **RESOLVED in T-057 (2026-09-21)**

For `block-private`, `checkWebhookTarget()` now returns the same allowed address set that dispatch
uses. `src/engine/dispatch.ts` posts through Node's built-in `http(s).request` with a per-request
`lookup` callback pinned to one checked address; the original hostname remains the HTTP Host and
TLS certificate/SNI name. A DNS-rebinding answer therefore cannot replace the checked socket
address. The guarded paths also refuse 30x redirects, closing the equivalent “approved URL redirects
to unchecked URL” bypass. This needed no new runtime dependency.

The explicit `SALESOS_GRANTS_WEBHOOK_HOSTS` exception remains deliberately unpinned: it exists for
operator-named internal receivers that may be private, so there is no public-address classification
to reuse. It still does not follow redirects. This is not a replacement for egress proxy policy,
signed/owned subscriptions, RBAC or a scheduled delivery worker.

## ~~T-052 debt — `style-src 'unsafe-inline'` in the console~~ **RESOLVED in T-054 (2026-09-18)**

The 19 inline `style` attributes and the inline style block that forced `'unsafe-inline'` into
`style-src` are gone: styling lives in `web/styles.css` (utility classes plus 21 width buckets for
the two dynamic bars) and the directive is now `style-src 'self' https://fonts.googleapis.com`.
`test/console-style-policy.test.mjs` asserts the markup side, so a `style` attribute, an inline style
block or an inline event handler coming back fails the suite instead of silently breaking the console
under the policy. Evidence: `docs/integration/T-054.md`.

## T-053 debt — one shared deployment key, held by the browser (accepted for the selected scope)

The console can present `SALESOS_GRANTS_API_KEY`, which means the shared secret lives in the
browser (tab storage by default, device storage with consent) while an operator uses the console.
The key is bearer-only (no per-user identity, no audit trail of *who* did a write, no revocation
short of rotating it for everyone), and a compromised browser profile exposes it. Mitigations:
header-only transport (never a URL), same-origin `connect-src`, and a strict CSP. On 2026-10-10 the
Human explicitly accepted this model for trusted operators on the standalone sidecar. It is not
suitable for multi-user/tenant access; per-user auth requires a separate Human-approved platform
change and is not an open item for the selected scope.
