# TARGET DEPLOYMENT ARCHITECTURE — verified shape vs. required shape

## 1. Decided architecture (HD-014, human, 2026-10-10 — the governing decision)

`salesos-grants` runs as a **restricted standalone sidecar**:

- One container, loopback-bound, behind a TLS-terminating reverse proxy at `grants.salesos.se`.
- Persistent JSON runtime on a named volume. **Not** the SalesOS system of record.
- One shared API key from the host secret store, for trusted operators.
- **No** per-user identity, **no** RBAC, **no** tenant isolation, **no** CRM writes, **no** live dispatch.
- Host adapter, runtime writes and live dispatch exist as dormant, default-OFF extension points.

Optional SalesOS integration (added by the 2026-10-21 clarification) is a SalesOS-owned proxy calling the Grants sidecar or in-process port — Grants itself stays independent and default-disabled.

## 2. Verified runtime shape (from executing the service in this sandbox)

```
node lib/cli.js server --host 127.0.0.1 --port 3131
  GET /health/live   → 200
  GET /health        → 200 {"ok":true,"grants":22,"companies":3,"applications":0,
                            "hostMode":false,"capabilities":{all false}}
  GET /health/ready  → 200
  GET /v1/grants     → 401 (no key) / 200 (with key)
  headers            → CSP, nosniff, referrer-policy, permissions-policy, x-request-id
  HSTS               → correctly absent over http
node lib/cli.js server --host 0.0.0.0  (no key)
  → REFUSES TO START: "Public exposure configuration is unsafe: SALESOS_GRANTS_API_KEY … is required."
```

The fail-closed startup guard is the single most valuable safety property in the deployment design: a misconfigured production deployment **cannot** accidentally serve insecurely.

## 3. Required production flow (and where it is unproven)

```
Internet
  │  HTTPS (443)
  ▼
[TLS terminator / reverse proxy]   ◄── UNVERIFIED: DNS, cert, renewal, header hygiene
  │  http, X-Forwarded-Proto: https, X-Forwarded-Host: grants.salesos.se
  ▼
[grants container, 127.0.0.1:3111] ◄── UNVERIFIED: image never built/tested here
  │   public origin guard satisfied ⇔ SALESOS_GRANTS_PUBLIC_ORIGIN=https://grants.salesos.se
  │                                  SALESOS_GRANTS_CORS_ORIGIN=same (never *)
  │                                  SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private
  │                                  SALESOS_GRANTS_API_KEY ≥32 bytes from secret manager
  ▼
[/app/data/runtime (named volume)]  ◄── FAILED: no working backup, no populated restore proof,
                                          no key escrow, no alerting
```

**Every arrow below the proxy is unverified in operation; the bottom box is a demonstrated failure.**

## 4. Deployment gates (ordered, each with acceptance criteria)

| # | Gate | Acceptance criteria | Owner |
|---|---|---|---|
| D1 | Image built & smoke-tested | `docker build` succeeds from clean checkout; container runs as `node` (not root); `/health/live`, `/health/ready` 200; `/v1/grants` 401/200; image contains no secrets; image digest recorded | CI agent |
| D2 | Compose topology validated | `docker compose -f compose.production.yml config` clean; volume mounts; loopback port publish confirmed | CI agent |
| D3 | Recovery proven | populated **synthetic** runtime → snapshot → verify → restore into new dir → record counts identical; corrupted snapshot rejected; wrong key rejected; key escrow path exercised | Ops agent (needs human approval) |
| D4 | Alerting live | deliberate backup failure raises an alert within one cycle; missing-run detected; freshness check daily | Ops agent |
| D5 | Proxy + TLS | cert valid & auto-renewing; backend unreachable from internet; only intended headers forwarded; HSTS present on https responses; CSP `connect-src` names the public origin | Human/HEL1 |
| D6 | Cutover | smoke checklist on `/health`, `/health/ready`, `/v1/contract`, console load, 401/200 matrix; rollback command documented and rehearsed | Human |
| D7 | Required checks | six `build-test (node, tz)` contexts required on `main`; up-to-date branch requirement; no direct pushes | Admin |

## 5. Explicit non-goals (do not add "for completeness")

- No PostgreSQL. Grants needs no relational store; adding one would require a new human decision and create the coupling HD-014 avoided.
- No Redis. Rate limiting and the dedup log are in-process/file by design.
- No Keycloak/OIDC for Grants. HD-014 decided against per-user identity; SSO for Grants is `X-02` (decision required), not implementation work.
- No Kubernetes. A single container with a named volume on one host is the decided shape.
- No multi-tenant sharding. See `X-01`/`X-02`.

## 6. Rollback

Current state: `restart: unless-stopped` + named volume means a bad image can be replaced by re-deploying a previous image **only if an immutable image reference is retained**. No registry, no tagging, no changelog exists (`G-T12`).

Minimum viable rollback (to be documented in `G-T08`):
1. Pin every deployment to an image **digest**, never `latest`.
2. Record the digest and commit SHA in `docs/STATUS.md` at deploy time.
3. Rollback = redeploy previous digest; the runtime volume is untouched because schema changes require an explicit version bump.
4. Because the runtime schema is versioned (`RUNTIME_STATE_VERSION = 1`), a rollback across a future schema bump **will** fail closed (`RUNTIME_STATE_UNSUPPORTED`) rather than corrupt data — acceptable, but the runbook must state it and require a pre-upgrade snapshot.
