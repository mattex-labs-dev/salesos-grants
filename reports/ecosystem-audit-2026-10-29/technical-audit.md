# TECHNICAL AUDIT — `salesos-grants`

**Audit date:** 2026-10-29
**Commit audited:** `5fa6d1f5f33c94a592608388ec24aeff417a9052` (`main`, 2026-10-28T00:51:37Z)
**Method:** direct repository inspection + independent local execution + GitHub API evidence. No prior report was trusted.
**Verdict legend:** `VERIFIED` (executed/observed in this pass) · `PARTIALLY VERIFIED` (some evidence, gaps named) · `UNVERIFIED` (no evidence obtainable) · `FAILED` (observed defect) · `BLOCKED` (external gate)

---

## 1. Scope and product shape

`salesos-grants` is published as `@salesos/grants@0.3.0`, licensed `UNLICENSED` (proprietary, MatteX / Mattias Liljenmalm — see `LICENSE`, `LICENSE-HISTORY.md`, merged PR #10).

It is **not a SaaS multi-tenant application**. It is a single-tenant sidecar with four documented surfaces (README):
library import, standalone HTTP service, CLI, and a zero-build static agent console.

Code size: 38 TypeScript source files, 8 085 LOC (`src/`), 34 test files.

**Architecture (VERIFIED by inspection):** clean separation — `src/engine/**` (pure domain: match, draft, deadlines, ics, strategy, freshness, webhook-policy), `src/api/**` (transport: `config.ts`, `http.ts`, `routes.ts`, `server.ts`, `openapi.ts`, `validation.ts`, `static.ts`, `metrics.ts`), `src/persist.ts` (JSON runtime store with file lock), `src/capabilities.ts` (feature-flag mechanism), `src/host/**` (dormant adapter boundary). The `server.ts` → `config.ts`/`http.ts` split (CODE-001) is real, not cosmetic: `server.ts` re-exports so the split is behaviour-neutral.

No database. Persistence is a versioned JSON document (`RUNTIME_STATE_VERSION = 1`) with `.bak` recovery and fail-closed corruption detection.

**Coupling:** no circular dependency found between `src` modules; `cli.ts` and `index.ts` are thin composition roots. Dependency surface is deliberately minimal — 3 npm packages total, **all dev-only** (`typescript`, `@types/node`, `undici-types`), zero runtime dependencies.

---

## 2. Build, type safety and code quality — VERIFIED

| Check | Command | Result |
|---|---|---|
| Install | `npm ci` | PASS — 3 packages, 0 vulnerabilities |
| Lint + credential scan | `npm run lint` | PASS — "2 web files, 4 catalog files, 252 tracked files scanned for credentials" |
| Typecheck | `npm run typecheck` (`tsc --noEmit`, `strict: true`) | PASS, no diagnostics |
| Build | `npm run build` | PASS |
| Dependency audit | `npm run audit` (`npm audit --audit-level=high`) | PASS — 0 vulnerabilities |
| OpenAPI drift | `npm run openapi:check` | PASS — "docs/openapi.json is in sync (30 paths)" |
| Whitespace/conflict markers | `git diff --check` | clean |
| Package leak check | `npm pack --dry-run` | 83 files, 155.1 kB, no `src/`, `test/`, `docs/`, `web/` leakage |

Static quality is genuinely enforced, not documented: `strict` TS, a repo-specific lint script that also scans for committed credentials, generated OpenAPI with a `--check` drift gate, and a bidirectional test (`test/openapi.test.mjs`) that parses route guards out of `server.ts` and compares them to the declarative route table **in both directions**.

---

## 3. Testing — VERIFIED (executed in this pass)

Executed independently in this sandbox (Node v22.22.3, npm 10.9.8), not taken from CI logs:

```
TZ=Europe/Stockholm npm test   →  # tests 348  # pass 348  # fail 0  # skipped 0
TZ=UTC              npm test   →  # tests 348  # pass 348  # fail 0
TZ=Pacific/Auckland npm test   →  # tests 348  # pass 348  # fail 0
npm run coverage               →  all files: 95.27 % lines | 85.35 % branches | 93.73 % functions
                                  (gates: 90 / 80 / 90 — PASS)
```

Timezone independence is real: identical 348/348 across UTC, Europe/Stockholm and Pacific/Auckland. This is the T-002 / R-10 invariant and it holds.

Targeted re-runs of the security-critical suites:

| Suite | Result |
|---|---|
| `test/runtime-snapshot.test.mjs` | 7/7 pass — AES-256-GCM snapshots, tamper/wrong-key rejection, permission enforcement |
| `test/persist.test.mjs` | 18/18 pass — corrupt state, `.bak` recovery, **T-037 stale-lock steal only when the recorded owner is provably dead** |
| `test/public-serving.test.mjs` + `test/production-hardening.test.mjs` | 18/18 pass |

Coverage of the risk areas is therefore real, not nominal. The **stale-writer protection** the master prompt asks about for SalesOS PR #72 has a directly analogous, tested implementation here (`src/persist.ts`, lock steal gated on dead-owner proof; release gated on still-owning the lock).

**Test-suite gaps (VERIFIED absences):**
- No container/image test — the Dockerfile is never built in CI (`ci.yml` has no `docker build` step).
- No test that exercises a TLS-terminating reverse proxy in front of the process (CSP/`X-Forwarded-*` behaviour is unit-tested, not integration-tested).
- No load/performance test; rate limiting is unit-tested only.
- `npm pack` / installed-package behaviour is not in `ci.yml` (it is in `scripts/ci-local.sh`, which is not run by CI).

---

## 4. CI/CD — VERIFIED, with one stale register

`.github/workflows/ci.yml` runs on `[self-hosted, linux, x64]`, matrix Node {20, 22} × TZ {UTC, Europe/Stockholm, Pacific/Auckland}, `max-parallel: 1`, `timeout-minutes: 20`, `permissions: contents: read`. All actions are SHA-pinned (CI-002).

**Observed evidence (this pass):**
- Lifetime runs: **54**
- Latest run `40798658162` (PR #12): **6/6 jobs SUCCESS**, executed by runner **`grants-zbook-isolated-02`**, jobs spanned 2026-10-29T01:09:58Z → 01:22:20Z
- Latest `main` push run `40611442634` (2026-10-28T00:51:37Z): SUCCESS
- Recent history also contains `failure` (runs 40560540456, 40560237286, 40560206393 on 2026-10-27) and many `cancelled` runs (2026-10-23/25) from superseded pushes

**Finding F-CI-1 (documentation defect, not a code defect) — `FAILED`:**
`BLOCKERS.md`, `TASKS.md`, `docs/STATUS.md` and `scripts/ci-local.sh`'s own header all state, as of the 2026-10-11 review, that no hosted run has verified runner availability ("no run has verified availability yet", "first hosted run is pending"). **This is factually stale.** Five green six-job runs on `grants-zbook-isolated-02` exist on 2026-10-28/29, plus green runs on 2026-10-25. BL-014's stated unblock condition ("Run the workflow on the approved runner; **if all six matrix jobs pass**, have an authorized GitHub admin configure the required checks") is **half satisfied**: the runner half is met; the admin half is not.

**Finding F-CI-2 — `BLOCKED`:**
`GET /repos/{owner}/{repo}/actions/runners` → **403** for this identity. The runner's *existence and execution* are proven; its **isolation properties** (separate OS/VM identity, no shared SSH keys/API secrets, no host Docker socket, cleanup between runs, resource limits) required by issue #8 gates 1–2 are **UNVERIFIED**.

**Finding F-CI-3 — `BLOCKED`:**
`GET /repos/{owner}/{repo}/branches/main/protection` → **403**. Whether `main` is protected and whether the six `build-test (node, tz)` contexts are *required* cannot be verified or configured from here. This keeps BL-003 open and means a green PR is **not** provably a merge gate.

---

## 5. Security — mixed: strong application controls, unproven operational controls

### 5.1 Application-level controls — VERIFIED, and unusually rigorous

Verified by executing the server (`node lib/cli.js server --host 127.0.0.1 --port 3131`):

| Control | Evidence |
|---|---|
| Fail-closed public exposure | `--host 0.0.0.0` with no API key → process refuses to start: *"Public exposure configuration is unsafe: SALESOS_GRANTS_API_KEY (or apiKey) is required."* |
| API key length floor when public | `MIN_PUBLIC_API_KEY_BYTES = 32`, enforced at startup |
| CORS cannot be `*` when public | must exactly equal the public origin (`assertSafePublicConfig`) |
| TLS required when public | origin must start with `https://` |
| SSRF policy mandatory when public | `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private` is required, not optional |
| Keyless probes only | `/health`, `/health/live`, `/health/ready` unauthenticated by design; every `/v1/*` route carries `apiKey: true` in the route table |
| Auth actually enforced | `GET /v1/grants` → **401** without key, **200** with key |
| Constant-time key compare | `crypto.timingSafeEqual` (T-040d) |
| Security headers | `Content-Security-Policy` (no `unsafe-inline` in `style-src`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` all observed on the wire |
| HSTS correctness | HSTS omitted on plain-HTTP responses (correct); emitted only for `https://` origins |
| CSP injection resistance | `normalisePublicHost` / `normalisePublicOrigin` reject anything that is not a plain hostname, then reconstruct via `new URL().origin` — an operator value cannot become arbitrary header text |
| Correlation ids | `x-request-id` observed; caller value reused only if it matches `^[A-Za-z0-9._-]{1,64}$` |
| Rate limiting | per-source-address rolling minute, default 600 |
| Body size cap | 1 MiB default, hard ceiling 50 MiB |
| Webhook host allowlist | optional; unset keeps scheme-check-only behaviour (documented residual risk) |
| Supply chain | 0 runtime dependencies; 3 dev-only packages; actions SHA-pinned; `npm audit` clean |

### 5.2 P0-1 — No tenant isolation or per-user authorization — **by explicit human decision, not an oversight**

`src/api/config.ts` + `src/host/*` + `HUMAN-DECISIONS.md` HD-014 confirm: **one shared API key**, no per-user identity, no RBAC, no tenant scoping. `RuntimeState` (`src/persist.ts`) holds flat `companies[]`, `applications[]`, `webhooks[]`, `dispatchLog[]` with no owner/tenant field anywhere in `src/types.ts`.

Anyone holding the key can read and modify every company, application and webhook in the deployment. **This is the accepted scope** ("Keep the existing shared API key … for trusted operators. Do not add per-user identity, RBAC or tenant isolation to this service under this decision"), and HD-014 explicitly says it "does not authorize multi-user or multi-tenant use".

**Assessment:** not a defect against the decided scope; a **hard blocker against any multi-customer, SaaS or partner-facing deployment**. It must be labelled as such and never silently marketed as multi-tenant. Any future multi-tenant use requires a new human decision plus a data-model change (tenant key on every record), a migration, and isolation tests.

### 5.3 P0-2 — Backup/restore of populated customer data is NOT proven — `FAILED` / open incident

Remote evidence (issues #6, #3) and the repository's own `docs/RUNTIME-RECOVERY.md` agree:
- The MATTEX off-host backup timer `grants-hel1-offhost-backup.timer` **failed** on 2026-10-23 with `ExecMainStatus=1`; the SSH/`find -printf` enumeration concatenated two filenames into one path, so remote SHA-256 verification had no valid file.
- Earlier "PASS" runs produced **118-byte** archives containing only the `runtime/` directory and **zero regular state files**. Three such archives exist (2026-10-21, -22, -23).
- HEL1 served `/health` reporting **22 grants, 0 companies, 0 applications**, all capabilities `false`. That is *consistent with* an intentionally empty runtime — it is **not** evidence of data loss and must not be reported as one.
- `scripts/runtime-snapshot.cjs` (AES-256-GCM, 0600 key in 0700 dir, atomic no-clobber publish, authenticated verify, restore into a new directory only) exists and is well built, but by its own documentation it is "**a local encrypt/verify/restore primitive, not an operational backup service**": no scheduling, no off-host replication, no key escrow/rotation, no retention, no write barrier.
- **No populated-state restore has ever been demonstrated** against real deployment data.

Because customer/application state is the product's only persistent asset, this is a genuine **P0 release gate**. The code to build on is good; the *operated* control does not exist.

### 5.4 P1 — Credential-adjacent surfaces

- `.env.production.example` is correctly a template with `replace-me`, and `SALESOS_GRANTS_API_KEY` is generated with `randomBytes(32).toString('base64url')` (43 chars → >32 bytes). `VERIFIED` safe to commit.
- `SALESOS_GRANTS_REQUEST_LOG=1` is enabled in the production example. Structurally logs metadata only (`buildLogLine` carries method/path/status/duration/request-id), **not** bodies or keys — `VERIFIED` by reading `src/api/http.ts`. Acceptable, but see DEC-004 on log retention/PII policy.
- `docs/RUNTIME-RECOVERY.md` warns that the snapshot key must be escrowed separately. Key loss = permanent data loss. No escrow exists → see P0-2.

---

## 6. Production operations — `PARTIALLY VERIFIED`

| Requirement | State | Evidence |
|---|---|---|
| Liveness endpoint | VERIFIED | `GET /health/live` → 200 |
| Readiness endpoint | VERIFIED | `GET /health/ready` → 200 |
| Health detail | VERIFIED | `{"ok":true,"runtimeState":"ok","catalogState":"ok","grants":22,...}` |
| Structured logs | VERIFIED | JSON lines, `service: salesos-grants`, 5xx-only by default |
| Contract endpoint | VERIFIED | `GET /v1/contract` key-protected, SHA-256-pinnable |
| Metrics | VERIFIED (exists) | `GET /v1/metrics`, key-protected |
| Graceful shutdown | PARTIALLY VERIFIED | drain implemented and referenced in STATUS.md; not re-executed here |
| Container image builds | **BLOCKED** | `docker` not installed in this environment; `ci.yml` never builds the image |
| Compose topology valid | **UNVERIFIED** | `docker compose config` not runnable here |
| DNS/TLS/reverse proxy for `grants.salesos.se` | **UNVERIFIED** | No route to HEL1 or the proxy; runbook `docs/deployment/public-host-grants-salesos-se.v1.md` is a plan, not evidence |
| Alerting | **FAILED** | None configured in-repo; issue #6 shows silent timer failure — nothing alerted |
| Backup schedule | **FAILED** | See P0-2 |
| Restore drill | **FAILED** | Never performed on populated data |
| Rollback procedure | PARTIALLY VERIFIED | `restart: unless-stopped`, immutable image tag absent (no registry pinning), no documented rollback rehearsal |
| Operational runbooks | PARTIALLY VERIFIED | CI-local runbook, public-host runbook, runtime-recovery doc all exist and are honest about limits |

---

## 7. Data integrity — `VERIFIED` for format, `UNPROVEN` for operations

- Runtime schema version is explicit (`RUNTIME_STATE_VERSION = 1`) and legacy files normalise to v1 on load; unsupported versions raise `RUNTIME_STATE_UNSUPPORTED` rather than guessing.
- Corrupt state is detected and `.bak` recovery is attempted; unreadable state raises `RUNTIME_STATE_CORRUPT` / `RUNTIME_STATE_RECOVERY_*` — never silently empty.
- Concurrent write safety: lock file with `LOCK_TIMEOUT_MS = 5000`, `LOCK_STALE_MS = 120000`, and **steal only after proving the recorded owner pid is dead**; release only if the lock still names this process. Tested (T-037).
- `MAX_DISPATCH_LOG_ENTRIES = 2000` bounds the dedup log; oldest dropped first (documented, silently lossy by design).
- Catalog (`data/grants/*.json`, 4 files: `2026`, `dk-2026`, `fi-2026`, `no-2026`) validates against a strict schema with negative fixtures under `test/fixtures/invalid/`. Issue #3 confirms the HEL1 catalog exactly matches pinned repo hashes by SHA-256 → the 22-grant catalog is source-reproducible.
- **Gap:** no migration/upgrade path test from an older on-disk shape beyond legacy-normalisation; no test for `state.json` growth beyond the dispatch log.

---

## 8. Console / frontend — `PARTIALLY VERIFIED`

`web/` is a zero-build static SPA (no bundler, no framework). Enforced by tests: `console-style-policy` (no inline styles/handlers so CSP can stay strict; every rendered class is defined in `styles.css`), `console-a11y` (skip link, landmarks, `aria-current`, `aria-pressed`, live region, focus restoration), `console-auth`, `console-empty-state`, `console-error-handling`, `console-style-policy`.

Not verified here: real-browser rendering, responsive behaviour, Lighthouse scores. The brand restyle (PR-era work, `branding/`) is present and test-guarded.

**Packaging boundary (HD-002):** `web/` is deliberately **not** in the npm tarball (confirmed by `npm pack --dry-run`), so `GET /` from an installed package is a documented 404. Any claim of a "packaged UI" would be false.

---

## 9. Integration readiness — `PARTIALLY VERIFIED` / externally `BLOCKED`

- A dormant host adapter exists (`src/host/contract.ts`, `src/host/adapter.ts`) behind `SALESOS_GRANTS_HOST_ADAPTER_ENABLED` (default **OFF**, invalid values also resolve to OFF with a diagnostic).
- `SalesOSGrantEnginePort` is stateless and documented to return the same result as `POST /v1/match` — integration without behavioural surprise.
- `GET /v1/contract` + `cli host-contract --verify` give a pinnable SHA-256 digest for a host to assert after install.
- `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED` and `…LIVE_DISPATCH_ENABLED` are separate, default OFF, and enforced via `requireCapability` (tested, incl. rejection of malformed values like `=nope`).
- **UNVERIFIED:** the SalesOS side of the contract. The consuming proxy lives in `mattex-labs-dev/salesos`, which returns 403. The cross-repo integration claim cannot be independently confirmed from this session.

---

## 10. Defect register (concrete, file-referenced)

| ID | Severity | Finding | Where | State |
|---|---|---|---|---|
| G-D1 | **P0** | No proof of populated-state backup/restore; off-host timer fails and archives are directory-only | `docs/RUNTIME-RECOVERY.md`, `scripts/runtime-snapshot.cjs`, issue #6 | FAILED |
| G-D2 | **P0** | No alerting on backup failure — the failure was silent for days | infra (not in repo), issue #6 | FAILED |
| G-D3 | **P1** | Required merge checks unset/unverifiable; `main` protection unverifiable | `.github/workflows/ci.yml`, BL-003 | BLOCKED |
| G-D4 | **P1** | Runner isolation properties unverified (labels/name proven, hardening not) | issue #8 gates 1–2 | UNVERIFIED |
| G-D5 | **P1** | Container image never built in CI; Dockerfile unexecuted here | `Dockerfile`, `ci.yml` | BLOCKED |
| G-D6 | **P1** | Deployment (DNS/TLS/proxy/healthcutover) unverified for `grants.salesos.se` | `docs/deployment/public-host-grants-salesos-se.v1.md` | UNVERIFIED |
| G-D7 | **P2** | BL-014/BL-003 registers and 4 documents stale after runner went green | `BLOCKERS.md`, `TASKS.md`, `docs/STATUS.md`, `scripts/ci-local.sh` header | FAILED |
| G-D8 | **P2** | Stale/merged branch debt: 14 of 15 non-main branches carry no unique work | remote refs | FAILED |
| G-D9 | **P2** | Orphaned planning doc `docs/PRODUCTION-TODO.md` exists only on `arena/01a0f67b` | branch `arena/01a0f67b` | FAILED |
| G-D10 | **P2** | No `web/`/installed-package or `npm pack` step in CI (only in `ci-local.sh`) | `ci.yml` | FAILED |
| G-D11 | **P2** | No container smoke test, no reverse-proxy integration test, no load test | `test/` | FAILED |
| G-D12 | **P3** | `MAX_DISPATCH_LOG_ENTRIES` truncation is silent | `src/persist.ts` | ACCEPTED |
| G-D13 | **P3** | Webhook host allowlist unset by default → SSRF surface relies on IP policy alone | `src/api/config.ts` | ACCEPTED |
| G-D14 | **P3** | No changelog/release automation; version 0.3.0 tagged nowhere (no git tags) | repo root | FAILED |

---

## 11. What is genuinely finished

Verified complete and evidence-backed:
catalog schema + validation, eligibility/match engine, drafting, deadlines/ICS across timezones, strategy, completeness, freshness, reminders, outcome/scoring model, pipeline CRUD, dry-run dispatch with dedup log, OpenAPI generation + serving + bidirectional drift test, security header policy with CSP injection resistance, public-exposure fail-closed guard, API-key auth with constant-time compare, rate limiting, body caps, structured logging with correlation ids, metrics, capability flags, host adapter boundary + contract digest, runtime JSON persistence with recovery and stale-lock protection, encrypted snapshot primitive, CLI with 10 subcommands, static console with brand + a11y + style-policy tests, npm packaging boundary, local CI matrix.

That is a substantial, high-quality body of work. **The remaining work is overwhelmingly operational and verification work, not feature work.**
