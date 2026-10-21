# Serving the console on `grants.salesos.se` — deployment runbook (v1, 2026-09-18)

> **Status:** code-side runbook for the intended single-sidecar deployment. The host name is a
> Human answer (HD-017); the restricted standalone model is the Human decision in HD-014
> (2026-10-10). DNS, TLS, proxy, backup and monitoring setup have **not** been verified here and
> remain operator/infra work.
> **Related:** `docs/integration/T-052.md`, `docs/HD-014-status-v1.md`, and `HUMAN-DECISIONS.md` HD-014/HD-017.

**Update 2026-10-21:** The Human confirmed Grants as a standalone product that can also be
enabled per tenant/profile through the already implemented SalesOS Grants proxy.
The public console remains a restricted trusted-operator surface, while the SalesOS
integration uses its own JWT, tenant entitlement and internal x-api-key bridge.
No default-on tenant module, host-adapter activation or live outbound is implied.
HEL1 PropertyX already owns port 3100; the existing grants.service.example
selects loopback port 3201. Configure GRANTS_SIDECAR_URL explicitly on HEL1.

## 1. What the answer settles — and what it does not

| Settled by "target host is `grants.salesos.se`" | Still open (must not be invented) |
|---|---|
| The service is reached by a **public hostname**, not by an internal-only sidecar address. | Who creates the DNS record, the certificate and the proxy (agent-infra lane). |
| TLS is terminated **in front of** this process (a public hostname without TLS is not a plan). | Which proxy product, which host, which port mapping. |
| The console is the public surface: `/` and `/v1/*` share one origin. | How the operator limits access to trusted key-holders, and who owns backup/restore and monitoring. |
| The process must assume its `Host`/proxy headers come from untrusted clients. | SalesOS/CRM writes and non-dry-run dispatch are explicitly **out of scope** under HD-014 (2026-10-10); changing either requires a new Human decision. |

`INFRA-TARGET-HOST-VERIFY-001` is therefore **partly answered**: the name exists, the
verification of DNS/TLS/proxy/runners does not. Nothing in this runbook was executed
against the real host — this environment has no access to `salesos.se`.

## 2. What this repository changed for it (T-052)

| Change | Why the public host needs it |
|---|---|
| Response policy on **every** route: CSP (`default-src 'self'`, `script-src 'self'`, explicit `connect-src`, `frame-ancestors`), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, and HSTS when the origin is https | A public page needs a policy that matches the console exactly: its own JS/CSS, one local image, the two Google font files, and same-origin `/v1/*` calls. Nothing else. |
| `SALESOS_GRANTS_PUBLIC_HOST` / `SALESOS_GRANTS_PUBLIC_ORIGIN` | The browser's origin (`https://grants.salesos.se`) and the process's view (HTTP behind a proxy) differ; the policy has to describe the former. |
| Defensive request parsing | **Measured defect:** one request with a malformed `Host` header (`Host: evil.test; x`) made `new URL()` throw outside the handler's `try/catch`, so no response was sent and the process exited with code 1 — a remote-triggerable crash on a public hostname. Now answered instead of fatal. |
| `resolveStatic` tolerance | A broken percent escape (`/%zz`) returned 500; it is a client mistake and now returns 404. |

## 3. Required configuration

Recommended: **bind loopback and let the proxy on the same host be the only way in.** The
default bind (`127.0.0.1:3000`) is already correct for that; `--host 0.0.0.0` is only
needed when the proxy runs on another machine, and then the port must be firewalled.

```ini
# /etc/salesos-grants.env  (owned by the host, never committed)
PORT=3111
SALESOS_GRANTS_HOST=127.0.0.1
SALESOS_GRANTS_PUBLIC_HOST=grants.salesos.se
SALESOS_GRANTS_CORS_ORIGIN=https://grants.salesos.se
SALESOS_GRANTS_API_KEY=<random 32+ bytes, from the host secret store>
# Structured request-log paths are route templates; identifiers are omitted.
SALESOS_GRANTS_REQUEST_LOG=1
# Webhook hardening, now that this process is reachable publicly:
SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private
# Do not configure an allowlist or receiver while real dispatch is disabled.
# Host integration and live dispatch stay OFF under HD-014:
SALESOS_GRANTS_HOST_ADAPTER_ENABLED=0
SALESOS_GRANTS_RUNTIME_WRITES_ENABLED=0
SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0
# RUNTIME_WRITES only gates local routes in host mode; standalone writes still require the API key.
```

`SALESOS_GRANTS_API_KEY` is **required**, not optional, for this deployment: `/` and
`/health` stay open, but every `/v1/*` route — including the write routes — is otherwise
unauthenticated (unset ⇒ no check at all, HD-007). Without it, anyone who reaches
`https://grants.salesos.se/v1/companies` can write to the runtime store.

**T-056 enforces this configuration at process startup.** A declared public origin or
non-loopback bind will not start unless the API key contains at least 32 UTF-8 bytes, the
public origin is HTTPS, `SALESOS_GRANTS_CORS_ORIGIN` exactly equals it (not `*`), and
`SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`. Malformed explicit host, origin or CORS
configuration is rejected instead of silently falling back. This is a deployment guard, not a replacement
for identity/RBAC or a tenant boundary. A real reminder send also needs the separate explicit
`SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=1` capability in every mode; previews remain available.

Since T-053 the console works with that key: it asks for it on first use (a key in
`sessionStorage` by default, on the device only if the user ticks "remember"), sends it as an
`x-api-key` header on every `/v1` call and never in a URL, and the report/calendar downloads fetch
the file so the header follows. HD-014 explicitly accepts this **shared deployment secret for
trusted operators**, not per-user login: anyone holding it acts as the operator, and there is no
per-person audit or revocation. This is not approved for multi-user or multi-tenant access.

The write routes persist locally to `data/runtime/state.json` on the named volume. That file may
contain sensitive company/application information; it is not the SalesOS system of record. Restrict
volume/backup access, keep the host adapter and real dispatch disabled, and establish and test an
off-host backup before storing real operational data.

## 4. Proxy contract

- Terminate TLS with a certificate for `grants.salesos.se`; redirect `http://` to `https://`.
- Forward: `Host`, `X-Forwarded-Proto`, `X-Forwarded-For`, `X-Request-Id` (optional).
- Do not rewrite the response headers: the CSP/HSTS values are computed by the process and
  are correct for the public origin once `SALESOS_GRANTS_PUBLIC_HOST` is set.
- Do not expose the sidecar port directly; firewall it to the proxy (or use the loopback bind).
- Body limit is 1 MiB in-process; keep the proxy limit at or above it.
- The process also limits `/v1/*` to 600 requests per source address per minute by default;
  tune `SALESOS_GRANTS_RATE_LIMIT_PER_MINUTE` only with an equivalent or stricter proxy/WAF
  policy. Health probes and static assets are not counted.

## 5. Verification (run after the proxy is up)

| Check | Command | Expected |
|---|---|---|
| TLS + HSTS | `curl -sI https://grants.salesos.se/health` | `200`, `strict-transport-security: max-age=31536000; includeSubDomains` |
| Policy | `curl -sI https://grants.salesos.se/ \| grep -i content-security-policy` | `connect-src 'self' https://grants.salesos.se`, `frame-ancestors 'none'`, and **no** `unsafe-inline` anywhere (T-054) |
| Origin awareness | `curl -s https://grants.salesos.se/health \| jq .publicOrigin` | `"https://grants.salesos.se"` |
| API is not open | `curl -s -o /dev/null -w '%{http_code}' https://grants.salesos.se/v1/stats` | `401` |
| Console works | open `https://grants.salesos.se/` in a browser | console renders, no CSP violations in the devtools console, matching + draft flows work; body text uses the design font (T-054 removed the inline block that used to override it) |
| Key prompt works | open the console without a key, then enter it | an "Unlock the console" view appears (not the create-profile view), a wrong key says the server rejected it, the right key loads data; "Lock" in the nav clears it; "remember on this device" survives a reload |
| Crash regression | `printf 'GET /health HTTP/1.1\r\nHost: evil.test; x\r\nConnection: close\r\n\r\n' \| nc grants.salesos.se 443` (or through the proxy) | any HTTP response; `systemctl status` still active afterwards |
| Direct access blocked | `curl -s -m 3 http://<host-ip>:3111/health` from outside | connection refused/timeout |

The last two are the checks specific to this slice: the first one would have killed the
process before T-052, the second is what keeps the sidecar an implementation detail.

## 6. Rollout / rollback

1. Deploy the branch/PR build (`npm ci && npm run build`), start under systemd with the env file.
2. Verify locally first: `curl -sI http://127.0.0.1:3111/health` → policy headers present,
   `publicOrigin` = `https://grants.salesos.se`, `webhookIpPolicy` = `block-private`.
3. Then point DNS/proxy at it and run section 5.
4. Rollback: stop the service and remove the DNS record/proxy vhost — the previous state
   (loopback-only sidecar) has no data migration to undo; the runtime store is local and
   gitignored, and no grant data changed.

## 7. Explicitly out of scope / external

- SalesOS/CRM writes, per-user identity and tenant isolation are not part of the selected standalone model. Revisit only with a new Human decision and a versioned host/data contract.
- Real webhook dispatch remains disabled; no receiver or allowlist is approved. Dry-run previews only.
- DNS, certificates, proxy product/configuration, firewall, encrypted off-host backup/restore, monitoring and deployment smoke are operator/infra work and have not been verified from this repository.
