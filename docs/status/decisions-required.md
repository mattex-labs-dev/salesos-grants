# Decisions required — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-18
> **Svarsläge:** allt som väntar på ett Human-svar är sammanställt i
> [`answers-needed-2026-09-18.md`](answers-needed-2026-09-18.md) (rekommenderade svar + mall).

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
`SALESOS_GRANTS_WEBHOOK_IP_POLICY` (`off` default | `block-private`). Nothing changes for a
deployment that does not set the variable, so the reserved question is unchanged: **whether to
switch it on, and which internal hosts to name in `SALESOS_GRANTS_WEBHOOK_HOSTS`** — that is the
host/deployment answer (see `INFRA-TARGET-HOST-VERIFY-001`, `HUMAN-DECISIONS.md` HD-014), still
Human-owned. **Update 2026-09-18:** the Human named the target host — `grants.salesos.se` (HD-017) —
so the operator decision now has its missing input: a public hostname reached through TLS means the
internal-target case is real, and `block-private` is the recommended setting for that deployment
(`docs/deployment/public-host-grants-salesos-se.v1.md` §3). Whether it is switched on, and which
internal hosts belong in the allowlist, stays Human/operator-owned. **Update 2026-09-21:**
T-057 closes the repository-side rebinding window for non-allowlisted guarded targets by pinning
Node's connection to the checked address and refusing redirects; this does not decide egress policy,
receiver ownership/signing or which internal hosts the operator intends to exempt.

## D-01 — HD-014: SalesOS host/CRM contract — **DECIDED 2026-09-16 (option B)**
*(canonical: `HUMAN-DECISIONS.md` HD-014; reservations: `../HD-014-reservations-v1.md`)*

- **Decision:** open, with the scope of the existing proposal (`docs/design/salesos-host-contract.v1.md`).
- **Shipped since (T-051, 2026-09-17):** the reserved flag mechanism
  (`SALESOS_GRANTS_HOST_ADAPTER_ENABLED` / `…RUNTIME_WRITES_ENABLED` / `…LIVE_DISPATCH_ENABLED`,
  all OFF) and the contract-first stateless adapter boundary (`docs/design/salesos-host-adapter.v1.md`).
- **Still open (not a question anymore, a sequence):** `INFRA-TARGET-HOST-VERIFY-001` must pass,
  then a PR-approved review, before any live wiring. T-032/T-014 stay gated on that sequence.

- **Why it matters:** it gates every live-integration feature and the security work
  around them.
- **Affected:** T-014 (host persistence/channel), T-032 (outbound webhook security),
  T-018 (score calibration from real outcomes), T-016/T-017 (languages/AI autofill).
- **Options:** (a) stay standalone with file runtime; (b) adapter behind explicit config;
  (c) direct CRM/API integration.
- **Recommended:** (b) — narrow adapter contract first, no secrets in repo, no live dispatch.
- **Scope narrowed 2026-09-11 (T-044):** the idempotency half of T-032 shipped without any host
  assumption. Only DNS-resolved IP/metadata-range blocking still waits on this decision.
- **Risks:** (a) caps the product at demo value; (c) needs authz/tenant/retention answers
  first and is the highest-risk option.
- **Can work continue?** Yes — and it did: T-051 delivered the contract half. The remaining work is
  host-side verification, not module code. **Status: DECIDED; implementation step 1 shipped; live
  wiring still gated on the host verification.**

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

## D-03 — Outbound webhook host policy (SSRF) — **partially resolved 2026-09-11** *(part of T-032)*

- **Why it matters:** `POST /v1/webhooks` accepts any URL and `fireDispatch()` will POST
  to it. Without a host policy a webhook can target internal services or cloud metadata
  endpoints from inside the deployment.
- **Affected:** `/v1/webhooks`, `engine/dispatch.ts`, T-032.
- **Already done (safe subset, 2026-09-11):** absolute `http(s)` scheme validation,
  `thresholdDays` 1–365, 5 s per-attempt timeout, and an optional host allowlist
  (`SALESOS_GRANTS_WEBHOOK_HOSTS`, comma-separated hostnames) enforced at subscription
  time — unset keeps today's behaviour so nothing breaks silently.
- **Remaining (needs the deployment answer):** DNS-resolved private/link-local/metadata IP
  blocking, and dispatch idempotency (a dedup key per hook + deadline).
- **Options:** (a) allowlist of configured hosts; (b) block private/link-local/metadata
  IP ranges after DNS resolution; (c) leave unrestricted and require the operator to
  configure network egress rules.
- **Recommended:** (a) + (b) behind config, because a sidecar inside the host network is
  exactly where SSRF hurts.
- **Risks:** (b) can break legitimate internal targets unless an allowlist exists first;
  T-057 pins non-allowlisted guarded sends and refuses redirects, but an operator
  allowlist is intentionally trusted and still needs an egress/receiver contract.
- **Human choice (2026-09-11):** implement the **config allowlist**; leave IP-range blocking
  and idempotency until the deployment model is known.
- **Can work continue?** Yes — dispatch is dry-run by default. **Status: allowlist shipped;
  IP policy blocked on D-01.**

## D-04 — Brand/UI alignment of the agent console

- **Why it matters:** `branding/BRAND_GUIDE.md` and `branding/tokens/brand-tokens.json`
  define an ink/graphite + `#FFC857` shell, while the shipped console (`web/styles.css`)
  uses its own pine `#16382c` / gold `#c4a35a` palette. `UI_IMPLEMENTATION.md` also assumes
  SalesOS platform components (AppShell, PermissionGate, …) that do not exist in this repo.
- **Affected:** `web/`, `branding/`, future host embedding.
- **Options:** (a) restyle the console to the brand tokens; (b) update the brand package to
  the shipping console; (c) leave as-is until the host shell exists (HD-014).
- **Recommended:** (c) then (a) — no point restyling a console that may be replaced by the
  host shell.
- **Risks:** (a) is churn if the host shell lands; (b) freezes an accidental design.
- **Can work continue?** Yes. **Status: OPEN, low urgency — no action while HD-014 is open.**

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
| Which decisions are still open in `HUMAN-DECISIONS.md`? | Only HD-014. |
