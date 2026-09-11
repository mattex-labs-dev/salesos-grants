# Decisions required — `salesos-grants`

> **Documentation status:** UP TO DATE
> **Reviewed:** 2026-09-11

Register of material questions that **cannot be resolved from repository evidence** and
therefore need a Human (product/business/legal) call. Governance decisions keep their
canonical home in [`../../HUMAN-DECISIONS.md`](../../HUMAN-DECISIONS.md) under `HD-NNN`;
this file is the working index, including questions not yet raised as `HD-` items.

Nothing here may be resolved by guessing. Work that does not depend on an open item
continues in parallel.

---

## D-01 — HD-014: SalesOS host/CRM contract *(canonical: `HUMAN-DECISIONS.md` HD-014)*

- **Why it matters:** it gates every live-integration feature and the security work
  around them.
- **Affected:** T-014 (host persistence/channel), T-032 (outbound webhook security),
  T-018 (score calibration from real outcomes), T-016/T-017 (languages/AI autofill).
- **Options:** (a) stay standalone with file runtime; (b) adapter behind explicit config;
  (c) direct CRM/API integration.
- **Recommended:** (b) — narrow adapter contract first, no secrets in repo, no live dispatch.
- **Risks:** (a) caps the product at demo value; (c) needs authz/tenant/retention answers
  first and is the highest-risk option.
- **Can work continue?** Yes — everything not touching host data (engine, catalog,
  console, local runtime) is unblocked. **Status: OPEN since 2026-09-07.**

## D-02 — HD-016: policy for expired catalog rows *(canonical: `HUMAN-DECISIONS.md` HD-016)*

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
- **Can work continue?** Yes. **Status: OPEN, raised 2026-09-11.**

## D-03 — Outbound webhook host policy (SSRF) *(part of T-032)*

- **Why it matters:** `POST /v1/webhooks` accepts any URL and `fireDispatch()` will POST
  to it. Without a host policy a webhook can target internal services or cloud metadata
  endpoints from inside the deployment.
- **Affected:** `/v1/webhooks`, `engine/dispatch.ts`, T-032.
- **Already done (safe subset):** absolute `http(s)` scheme validation, `thresholdDays`
  1–365, 5 s per-attempt timeout.
- **Options:** (a) allowlist of configured hosts; (b) block private/link-local/metadata
  IP ranges after DNS resolution; (c) leave unrestricted and require the operator to
  configure network egress rules.
- **Recommended:** (a) + (b) behind config, because a sidecar inside the host network is
  exactly where SSRF hurts.
- **Risks:** (b) can break legitimate internal targets unless an allowlist exists first;
  DNS rebinding is only partially mitigated without a pinned-IP fetch.
- **Can work continue?** Yes — dispatch is dry-run by default. **Status: OPEN, needs the
  deployment answer from D-01 first.**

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
- **Can work continue?** Yes. **Status: OPEN, low urgency.**

## D-05 — Catalog freshness as a CI gate

- **Why it matters:** the freshness report exists (T-039) but nothing runs it automatically.
- **Options:** (a) informational CI job writing an artifact; (b) hard failure when a `DEAD`
  row exists or `checkedOn` exceeds the threshold; (c) no CI involvement.
- **Recommended:** (a) first. GitHub Actions is currently non-functional (BL-014), so a hard
  gate would not run at all, and a false failure would block merges the moment Actions returns.
- **Risks:** (b) blocks merges on content drift that may be intentional during a review cycle.
- **Can work continue?** Yes. **Status: OPEN, depends on BL-014 for any CI option.**

---

## Not decisions — answered by repository evidence

| Question | Answer from the repo |
|---|---|
| Is the Nordic catalog implemented? | Yes — 22 rows (16 SE/EU + 6 DK/NO/FI), T-024 and T-036 merged. |
| Are closed calls still sold as actionable? | No, since T-038 (2026-09-11). |
| Does the API validate `days`? | Yes, 400 on non-integer/out-of-range (2026-09-11). |
| Is `web/` shipped in the npm package? | No (HD-002). |
| Which decisions are still open in `HUMAN-DECISIONS.md`? | Only HD-014 and HD-016. |
