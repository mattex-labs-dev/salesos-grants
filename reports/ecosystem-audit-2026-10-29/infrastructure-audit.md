# INFRASTRUCTURE AND DEPLOYMENT ANALYSIS

**Hard constraint, stated up front:** this session has **no network route** to MATTEX, ZBOOK or HEL1, no `/repos` directory, no SSH/Tailscale credentials, and no environment variables referencing those hosts. Everything below is either (a) evidence from the accessible repository, or (b) evidence quoted from issue bodies written by sessions that *did* have access. Nothing is inferred as if observed.

`VERIFIED` = observed in this pass · `REPORTED` = claimed by a prior session in an issue body, not independently re-observed · `UNVERIFIED` = no evidence · `BLOCKED` = cannot reach.

## 1. Environment map — actual state of knowledge

| Environment | Expected role (per master prompt) | Reachable | What we actually know |
|---|---|---|---|
| **MATTEX** workstation (Win11/WSL2) | Local dev + CI, Docker, local AI tooling, self-hosted runner host | **NO** | Issue #6 REFERENCES a systemd **user** timer `grants-hel1-offhost-backup.timer` running on a MATTEX-class node. Issue #8 REFERENCES independent runners for SalesOS, Nova, LegalOS as systemd user services. Both `REPORTED`. |
| **ZBOOK** (Windows/Hyper-V/Ubuntu) | Dev + staging, PostgreSQL integration tests, Compose, local models | **NO** | Strong indirect evidence: the CI runner that executed six green jobs is literally named **`grants-zbook-isolated-02`** (`VERIFIED` via Actions jobs API). So the ZBOOK node hosts the Grants runner. |
| **HEL1** | Production/staging: proxy, PostgreSQL, Redis, Keycloak, SalesOS-family deployments, OpenClaw gateway | **NO** | Issue #3 `REPORTED` a read-only inspection on 2026-10-22: standalone `salesos-grants` at commit `036376e3…` served `/health` with **22 grants, 0 companies, 0 applications**; capabilities `hostMode=false`, `hostAdapter=false`, `runtimeWrites=false`, `liveDispatch=false`; `/var/lib/salesos-grants/runtime/` present but **0 files**. Issue #6 `REPORTED` three 118-byte archives (2026-10-21/-22/-23). |
| GitLab mirrors / backups | Mirror/backup | **NO** | No evidence of existence either way. |
| Local `/repos` | Multi-repo checkout | **NO** | `ls /repos` → *No such file or directory* (`VERIFIED` absence). |

**Consequence:** an "optimal workload division" or "infrastructure cost" analysis across MATTEX/ZBOOK/HEL1 cannot be evidence-based in this session. It is recorded as `X-05 BLOCKED` with the specific commands an authorized agent must run.

## 2. The one infrastructure fact this repo does establish — and it is the critical one

`salesos-grants` on HEL1 is a **credentialed read-only sidecar with no data**. Its serving state is healthy (22-grant catalog, `/health` ok) but:

- Runtime is empty → all its durable value is zero right now, so the P0 backup gap has **not yet caused loss**.
- The catalog matches pinned repo hashes exactly (issue #3) → the product state is **fully reproducible from Git**.
- Therefore the correct sequencing is: **fix recovery before enabling writes**, not after. Enabling `runtimeWrites` on HEL1 today would cross a line where an unproven backup becomes a real data-loss exposure.

This is the single highest-leverage infrastructure decision in the assessed scope: **keep writes OFF on HEL1 until `G-T04`–`G-T07` and `G-T10` are green.**

## 3. Self-hosted runner assessment (the only CI infrastructure we can verify)

| Property | Finding | Confidence |
|---|---|---|
| Runner exists and executes Grants jobs | Runner `grants-zbook-isolated-02`, group `Default`, labels `[self-hosted, linux, x64]`, ran all 6 jobs of run `40798658162` | **VERIFIED** |
| Jobs dispatch promptly | Job starts ~17 s after scheduling; full matrix ≈ 12 min with `max-parallel: 1` | **VERIFIED** |
| Runner inventory via API | `GET /actions/runners` → **403** | **BLOCKED** |
| Isolated OS/VM identity, no shared SSH keys/API secrets, no host Docker socket | No evidence | **UNVERIFIED** |
| Pinned runner version, FS least privilege, cleanup between runs, resource limits | No evidence | **UNVERIFIED** |
| Cross-repo contamination risk (Grants PR code on a runner that also serves SalesOS/Nova/LegalOS) | Issue #8 explicitly forbids reusing a SalesOS runner for Grants code; nothing proves it isn't happening now | **UNVERIFIED — treat as RISK** |

**Risk R-INF-1 (P1):** a self-hosted runner executing **pull-request code** without proven isolation is a supply-chain entry point into the developer network. `.github/workflows/ci.yml` triggers on `pull_request` **and on every `push` to any branch** (`on: push:` with no branch filter). Any collaborator able to push a branch causes arbitrary code execution on `grants-zbook-isolated-02`. Mitigations that should be verified or added:
1. Restrict `on: push` to `branches: [main]` plus a tag filter (removes the broadest trigger).
2. Require approval for fork PR workflows (repo setting).
3. Confirm the runner is ephemeral (fresh VM/container per job) — the CI comment claims "isolated/ephemeral", the evidence for it is **zero**.
4. Give the runner no network path to HEL1 production, no shared SSH keys, no cloud credentials.

## 4. Deployment topology as configured (repo evidence)

`compose.production.yml`:
- `grants` service, `restart: unless-stopped`, `env_file: .env.production`, `NODE_ENV=production`, `PORT=3000`, `SALESOS_GRANTS_HOST=0.0.0.0`, `CATALOG_REFRESH_MS=0`.
- Port publish `127.0.0.1:3111:3000` — **not exposed to the internet**; a TLS-terminating proxy is required in front. Correct.
- Named volume `grants-runtime:/app/data/runtime` — persistence survives container replacement; **backup is entirely out of scope of this file**.
- Healthcheck uses `/health/live` (dependency-light). Note: `/health/live` will not detect a broken catalog; an orchestrator could keep an unhealthy-but-live container. Consider `/health/ready` for the compose healthcheck.

`Dockerfile`: multi-stage; build stage runs `npm run lint && typecheck && build` with `npm ci --ignore-scripts`; runtime stage `USER node`; only `lib/`, `data/grants`, `web/`, `package.json` copied; explicit `chown node:node` on the runtime dir; `HEALTHCHECK` on `/health/live`. No secrets baked. **Sound by inspection; unexecuted (`docker` absent).**

**Finding F-DEP-1 (P1):** no `SALESOS_GRANTS_PUBLIC_HOST/ORIGIN` value in `compose.production.yml` — it comes from `.env.production`, which is correctly git-ignored. But because the process fails closed, a missing/typo'd value means the container **will crash-loop** rather than serve insecurely. That is the right failure mode, and it means the compose healthcheck alone cannot distinguish "crash-looping on bad config" from "starting". Deployment runbook must check `docker logs` for `PublicExposureConfigurationError`.

## 5. Observability gap (P0-adjacent)

- In-repo: structured JSON logs (5xx by default), `x-request-id` correlation, `/v1/metrics` (key-protected), `/health`, `/health/live`, `/health/ready`.
- Not in repo, not evidenced anywhere: log aggregation, retention, metric scraping, **alerting rules**, uptime checks, backup-success alerting.
- Consequence, demonstrated by issue #6: a backup timer failed and produced false-green output, and **nothing alerted**. This is not a missing nice-to-have; it is the mechanism by which the backup gap stayed invisible.

## 6. Cross-node dependency map (evidence-limited)

```
GitHub (mattex-labs-dev) ── Actions ──► grants-zbook-isolated-02 (ZBOOK, self-hosted)   [VERIFIED]
        │
        ├─ org repo access via installation token ──► only salesos-grants readable      [VERIFIED]
        │
HEL1 ──► salesos-grants sidecar (loopback:3111) ──► TLS proxy ──► grants.salesos.se      [REPORTED only]
        │        runtime volume /var/lib/salesos-grants/runtime (0 files)               [REPORTED]
        │
MATTEX systemd user timers ──► grants-hel1-offhost-backup.timer ──► HEL1 archives        [REPORTED, FAILING]
                              SalesOS / Nova / LegalOS runners                            [REPORTED]
```

Unverified links: any Redis/Keycloak/PostgreSQL dependency of the **Grants** product (there is none in code — Grants has zero runtime dependencies and no DB), and whether the proxy forwards `X-Forwarded-Proto`/`X-Forwarded-Host` correctly (this governs CSP `connect-src` and HSTS behaviour).

## 7. Workload placement recommendation (conditional, and explicitly provisional)

Given only what is verified:

1. **ZBOOK** — keep as the CI runner host, but make it **ephemeral per job** and network-isolated from HEL1. Do not add production duties.
2. **HEL1** — keep as the only place real state lives. Grants should remain a single loopback-bound container with a named volume. Do **not** run Grants' backup from a node that cannot reliably enumerate remote filenames (issue #6 root cause); either run backup locally on HEL1 and push out, or fix the remote enumeration properly.
3. **MATTEX** — orchestration/agents only; do not give it production database or deployment credentials.
4. **Do not** introduce PostgreSQL, Redis or Keycloak for Grants. The product's decided scope needs none of them, and adding them would create exactly the coupling the master prompt warns about (and would require an HD-014 replacement decision).

This recommendation is **UNVERIFIED against actual machine resources** (CPU/RAM/disk/connectivity of each node is unknown here) and must be confirmed by an agent with node access — see `NEXT-EXECUTION-BATCH.md` step 2.
