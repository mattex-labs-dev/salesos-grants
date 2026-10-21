# SalesOS host adapter contract v1 (T-051)

> **Documentation status:** UP TO DATE (dormant future integration contract)
> **Reviewed:** 2026-10-11
> **Status:** implemented behind default-OFF flags. HD-014 selected standalone operation; no live host wiring is authorized.

_Input: `docs/design/salesos-host-contract.v1.md` (T-026 decision pack), T-051 implementation,
and the current HD-014 decision (standalone, 2026-10-10). The earlier option-B decision note is superseded._

## 1. What this is

The adapter is the **only** supported way for a host product to use the grants
engine in-process, and the pair of `/v1/match` + `/v1/contract` is the supported
HTTP surface for hosts that cannot import the package. It replaces "import the
engine internals and hope" with a typed, versioned, testable contract.

```text
PropertyX / SalesOS / LegalOS
        │  SalesOSGrantEnginePort   (in-process, option A)
        │  or POST /v1/match …      (sidecar, option B)
        ▼
Host adapter boundary  ← src/host/{contract,adapter}.ts
        ▼
Deterministic engine   ← src/engine/*, src/application/draft.ts
        ▼
Catalog data           ← data/grants/*.json (human-governed)
```

The boundary is deliberately narrow. It is **not** an agent runtime, it does not
call OpenClaw or any model provider, and it does not know that other products
exist. A runtime (OpenClaw today, something else tomorrow) stays the host's
concern.

## 2. The port

```ts
import { createHostAdapter } from '@salesos/grants';

const grants = createHostAdapter({ env: process.env }); // throws unless enabled

grants.match({ company, lang: 'sv', now });
grants.draft({ company, grantId, lang });
grants.reminders({ lang, maxDays, now, includeClosed });
grants.completeness(company);
grants.aid({ company, applications });        // host-owned pipeline rows
grants.strategy({ company, applications, lang, now });
grants.describe();                            // contract id, version, digest, flags
```

| Operation | Input | Output | Deterministic with `now` |
|---|---|---|---|
| `match` | `CompanyProfile` + `lang` + optional `now`/`weights` | `MatchResult` (`matches[]`, `followUpQuestions[]`) | yes |
| `draft` | `CompanyProfile` + `grantId` + `lang` | `{ grantId, lang, markdown }` | n/a (pure) |
| `reminders` | `lang` + `maxDays` (1–3650, default 45) + optional `now` | `DeadlineReminder[]` with exact `closesOn` | yes |
| `completeness` | `CompanyProfile` | `CompletenessReport` | n/a (pure) |
| `aid` | `CompanyProfile` + optional `ApplicationRecord[]` | `AidHeadroom` | n/a (pure) |
| `strategy` | `CompanyProfile` + optional `ApplicationRecord[]`/`lang`/`now` | `StrategyPlan` (phases, aid, `reportMarkdown`) | yes |

`describe().operations` is generated from the same constant the contract digest
covers, so the port cannot advertise an operation the contract does not describe
(tested).

### Guarantees the host may rely on

1. **Unknown ≠ pass.** A missing profile fact never becomes an eligibility pass; it
   becomes `unknown`, which is `needs-review` for hard rules and a follow-up
   question for soft ones. The adapter never infers or coerces facts.
2. **Stateless.** No operation reads `data/runtime/state.json` or any CRM. The
   host passes its own `applications` and `weights`. Verified in
   `test/host-adapter.test.mjs`: the port keeps working while the local runtime
   store is corrupt, and calling it creates no files.
3. **Deterministic.** Same catalog + profile + `lang` + `now` ⇒ byte-identical
   result, so a host can cache, diff or store derived snapshots safely.
4. **Same answer in both deployment modes.** `adapter.match({...})` equals
   `POST /v1/match?now=…` for the same input — asserted by deep equality in the
   test suite, so a host can switch between option A and option B without a
   behavioural surprise.
5. **Errors are typed.** Every rejection carries `code` + HTTP-compatible `status`:
   `INVALID_REQUEST` (400), `CAPABILITY_DISABLED` (403), `GRANT_NOT_FOUND` (404),
   `CONTRACT_VERSION_INCOMPATIBLE` (409).
6. **Nothing is written.** The adapter creates, updates and deletes nothing —
   not in the module's runtime store, not in the host.

### What never crosses the boundary

Secrets and credentials; raw private e-mail threads or background documents;
customer PII beyond the matching/application fields; gitignored private profiles;
another product's database or CRM internals. The full list is machine-readable in
`HOST_CONTRACT.dataBoundary.neverCrosses`.

## 3. Capability flags (default OFF)

HD-014's reservations require the flags to exist **before** any host wiring, and
this is the only flag mechanism in the repository — do not add a second one.

| Capability | Environment variable | Default | Effect when ON |
|---|---|---|---|
| `hostAdapter` | `SALESOS_GRANTS_HOST_ADAPTER_ENABLED` | **off** | `createHostAdapter()` works; the module declares itself embedded in a host; the host-mode guards below become active |
| `runtimeWrites` | `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED` | **off** | While in host mode, `POST/PUT /v1/companies`, `POST/PATCH/DELETE /v1/applications` and `POST/DELETE /v1/webhooks` stay available |
| `liveDispatch` | `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED` | **off** | In every runtime mode, `POST /v1/reminders/dispatch { dryRun: false }` actually sends; previews stay available |

Parsing is strict: only `1`, `true` or `yes` (case-insensitive, trimmed) enable a
flag. `0`/`false`/`no`, an empty value and an unrecognised value all leave it
**off**; an unrecognised value is additionally reported as invalid so a typo is
visible instead of mysterious.

Standalone behaviour is unchanged when no flag is set — that is asserted by the
test suite, not assumed.

### Host-mode guards

With `hostAdapter` on and `runtimeWrites` off, the local demo write surface is
refused with

```json
{ "error": "capability 'runtimeWrites' is disabled: set SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=1 …",
  "code": "CAPABILITY_DISABLED", "capability": "runtimeWrites",
  "envVar": "SALESOS_GRANTS_RUNTIME_WRITES_ENABLED" }
```

This is the anti-drift rule from the decision pack §8 row 4: while a host is the
system of record, the sidecar must not silently become a second CRM. Reads and
previews (`GET /v1/…`, `POST /v1/match`, `dryRun` previews) stay available; only
writes and real sends are gated.

## 4. Observability

- `GET /health` adds `hostMode`, `capabilities`, `capabilityEnvVars` and
  `invalidCapabilityValues` (no secrets).
- `GET /v1/contract` returns the descriptor, its digest and the effective flags.
  It sits behind `x-api-key` when that is configured, like every other `/v1/*`.
- `GET /v1/metrics` is unchanged.

## 5. Compatibility

`contractVersion` is `major.minor.patch`:

- **major** — a breaking change to an existing operation or result shape;
- **minor** — additive (a new operation or an optional field);
- **patch** — documentation only, no behavioural change.

A host pinned at `1.0.0` may talk to this build when the major matches and the
host minor is ≤ the service minor. A host built for a *newer* minor is rejected
(`CONTRACT_VERSION_INCOMPATIBLE`, 409), because it expects operations this build
does not expose. Use `assertContractCompatible(hostVersion)` at host startup and
`describe().digest` if the host wants an exact pin.

## 6. Verification a host can run

```bash
node lib/cli.js host-contract              # contract, digest, effective flags
node lib/cli.js host-contract --verify     # structural + version + catalog + adapter checks
node lib/cli.js host-contract --json       # machine-readable, for a host's CI
curl -s localhost:3000/v1/contract         # same descriptor over HTTP
```

`--verify` exits non-zero on a failing check; with the adapter capability off it
reports the adapter check as a **skip**, never a failure.

## 7. Current scope and future decisions

- **Current decision (HD-014, 2026-10-10):** the product remains a restricted standalone sidecar. The adapter is dormant; do not enable it or add CRM/database writes under this decision.
- A future integration would still need a new Human-approved host, identity, data, persistence and migration contract; this document alone is not authorization.
- The public deployment may use the planned host `grants.salesos.se` only through the TLS-terminating proxy and loopback application bind (HD-007/HD-017); real DNS/proxy/firewall operation is not verified here.
- DNS-resolved IP/metadata blocking is implemented in T-032b behind `SALESOS_GRANTS_WEBHOOK_IP_POLICY`; public startup requires `block-private`. T-057 pins guarded connections and refuses redirects. HD-014 keeps **live dispatch off**, so no receiver or allowlist is currently approved.
- Data retention and residency: the host owns retention; the module stores nothing
  new in this lane.
- Model/provider use: none. AI features remain blocked on their own decisions
  (T-016/T-017); when they arrive they go through the shared platform, not
  through this adapter.

## 8. Change rules

1. Adding an operation or an optional field is a `minor` bump and must keep the
   existing operations byte-identical (the parity and determinism tests guard it).
2. Changing an existing result shape is a `major` bump and requires a Human
   decision — other products may already depend on it.
3. The contract must stay runtime-agnostic. No OpenClaw/runtime import may appear
   in `src/host/**` or `src/api/**`.
4. No new flag mechanism: extend `src/capabilities.ts`, keep the default OFF, and
   document the variable here and in `docs/README.md`.
