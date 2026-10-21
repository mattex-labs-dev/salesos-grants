# Decisions required — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-10-11
> **Svarsläge:** HD-014 is closed for the current standalone scope. Human approved the existing
> isolated/ephemeral CI runner labels `self-hosted, linux, x64`; a green hosted run and required-check
> setup remain outstanding (BL-014/BL-003). The 2026-09-18 answer sheet is historical.

Register of material questions that **cannot be resolved from repository evidence** and
therefore need a Human (product/business/legal) call. Governance decisions keep their
canonical home in [`../../HUMAN-DECISIONS.md`](../../HUMAN-DECISIONS.md) under `HD-NNN`;
this file is the working index, including questions not yet raised as `HD-` items.

Nothing here may be resolved by guessing. Work that does not depend on an open item
continues in parallel.

---

## D-03 — (update 2026-09-17) webhook IP policy: code shipped, decision still reserved

`T-032b` implements the half of D-03 that does **not** depend on the deployment answer: address
classification (loopback, RFC1918, link-local incl. metadata `169.254.169.254`, CGNAT, ULA,
multicast, reserved/documentation/benchmarking ranges, and IPv4 embedded in IPv6) and its
enforcement at subscription time and before every dispatch send, behind
`SALESOS_GRANTS_WEBHOOK_IP_POLICY` (`off` default | `block-private`). For a public deployment the startup guard now requires `block-private`; the Human's 2026-10-10
HD-014 outcome keeps live dispatch off, so no receiver or allowlist is approved. The operator must
retain the strict policy when deploying; any future real receiver/allowlist requires a separate
explicit approval. **Update 2026-09-21:** T-057 closes the repository-side rebinding window for
guarded targets by pinning Node's connection to the checked address and refusing redirects; it does
not select or configure a receiver.

**2026-10-21 superseding interpretation:** standalone product PLUS optional SalesOS integration, using the existing SalesOS-side Grants proxy and SalesOS-owned tenant entitlement. Standalone local persistence and shared-key restrictions remain; no direct host-mode data mirroring, tenant auto-activation, or outbound. See HUMAN-DECISIONS.md HD-014 latest clarification.

## D-01 — HD-014: SalesOS host/CRM contract — **CLOSED FOR CURRENT SCOPE (Human, 2026-10-10)**
*(canonical: `HUMAN-DECISIONS.md` HD-014; status: `docs/HD-014-status-v1.md`)*

- **Decision:** keep the restricted standalone sidecar, local JSON state on a persistent volume, and shared API key for trusted operators. No SalesOS/CRM writes, per-user identity/RBAC, tenant isolation or live webhook dispatch under the selected scope.
- **Operational boundary:** loopback behind the TLS-terminating proxy; keep host-adapter/live-dispatch flags OFF; public deployment still requires the fail-closed API key, HTTPS/same-origin CORS and `block-private` checks. Treat runtime data as sensitive and arrange operator-owned off-host backups.
- **History:** the 2026-09-16 option-B note was inconsistent with the canonical OPEN entry and is superseded by the explicit 2026-10-10 Human outcome.
- **Effect:** T-014 is deferred; T-032 real-send deployment is deferred while dispatch is disabled. T-051's adapter remains dormant. A future identity/CRM/DB flow requires a new Human decision and a versioned data contract.
- **Can work continue?** Yes for the existing standalone scope. Real host/CRM wiring is not a remaining task in that scope; DNS/TLS/proxy/backup/monitoring and hosted CI are separate external operations.

## D-02 — HD-016: policy for expired catalog rows — **DECIDED 2026-09-11** *(canonical: `HUMAN-DECISIONS.md` HD-016)*

- **Why it matters:** two of 22 catalog rows have closed windows as of 2026-09-11
  (`vinnova-test-demo-smf-2026` — non-recurring, therefore dead; `eurostars` — closed until
  the next call). `AGENTS.md` §3.4 forbids agents from changing grant facts without a
  primary source and Human review, so the data half is a decision, not a bug fix.
- **Affected:** `data/grants/2026.json`, catalog freshness gating, customer trust.
- **Options:** (a) keep the row with the honest “closed” wording until a new call is
  verified; (b) delete it; (c) move it to watchlist docs; (d) update to the next edition
  after primary-source verification.
- **Recommended:** (a) for dead rows + update recurring rows when the next round is published;
  freshness report stays informational until a cadence exists.
- **Risks:** (b) loses sourced history and may delete a row whose successor has not been
  verified; (d) invents facts if done without a fresh source fetch.
- **Mitigation already shipped:** T-038 removed the customer-facing harm (closed calls are
  ranked last, never recommended as “apply”, never proposed as a next action).
- **Decision (Human, 2026-09-11):** keep expired rows with the honest “closed” wording;
  update recurring rows when the next round is published and source-dated; the freshness
  report stays informational (no CI gate); 90-day threshold; Human remains the fact gate per row.
- **Can work continue?** Yes. **Status: CLOSED.**

## D-03 — Outbound webhook host policy (SSRF) — code complete, live dispatch deferred

- **Implemented:** URL validation, bounded retries/timeouts, dispatch idempotency, private/metadata
  address classification, checked-address pinning and redirect refusal (T-032b/T-044/T-057).
- **Current policy:** public startup requires `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`.
  HD-014 keeps `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0`; therefore no receiver or host allowlist
  is approved or required for the current standalone deployment.
- **Future change:** enabling real sends requires a new Human decision naming the receiver,
  allowlist and operational owner. Never weaken the classifier or add a bypass.

## D-04 — Brand/UI alignment of the agent console

- **Why it matters:** `branding/BRAND_GUIDE.md` and `branding/tokens/brand-tokens.json`
  define an ink/graphite + `#FFC857` shell, while the shipped console (`web/styles.css`)
  uses its own pine `#16382c` / gold `#c4a35a` palette. `UI_IMPLEMENTATION.md` also assumes
  SalesOS platform components (AppShell, PermissionGate, …) that do not exist in this repo.
- **Affected:** `web/`, `branding/`, future host embedding.
- **Options:** (a) restyle the console to the brand tokens; (b) update the brand package to
  the shipping console; (c) keep the standalone console as-is until a separate branding review.
- **Recommended:** (c) then (a) — no point restyling a console that may be replaced by the
  host shell.
- **Risks:** (a) is churn if the host shell lands; (b) freezes an accidental design.
- **Can work continue?** Yes. **Status: OPEN, low urgency — independent of the resolved HD-014 scope.**

## D-05 — Catalog freshness as a CI gate — **DECIDED 2026-09-11**

- **Why it matters:** the freshness report exists (T-039) but nothing runs it automatically.
- **Options:** (a) informational CI job writing an artifact; (b) hard failure when a `DEAD`
  row exists or `checkedOn` exceeds the threshold; (c) no CI involvement.
- **Recommended:** (a) first. GitHub Actions is currently non-functional (BL-014), so a hard
  gate would not run at all, and a false failure would block merges the moment Actions returns.
- **Risks:** (b) blocks merges on content drift that may be intentional during a review cycle.
- **Decision (Human, 2026-09-11):** **informational only** — the report is available via CLI,
  API and the console banner; no CI job and no hard failure. Threshold stays 90 days.
- **Can work continue?** Yes. **Status: CLOSED.**

---

## Not decisions — answered by repository evidence

| Question | Answer from the repo |
|---|---|
| Is the Nordic catalog implemented? | Yes — 22 rows (16 SE/EU + 6 DK/NO/FI), T-024 and T-036 merged. |
| Are closed calls still sold as actionable? | No, since T-038 (2026-09-11). |
| Does the API validate `days`? | Yes, 400 on non-integer/out-of-range (2026-09-11). |
| Is `web/` shipped in the npm package? | No (HD-002). |
| Which decision in `HUMAN-DECISIONS.md` was open for the integration scope? | HD-014 is now DECIDED (2026-10-10): standalone sidecar; no live CRM integration or dispatch. |
