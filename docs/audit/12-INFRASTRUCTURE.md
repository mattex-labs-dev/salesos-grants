# 12 — Infrastructure audit

## Inventory

| Artifact | Result |
|---|---|
| Dockerfile / compose | MISSING |
| Kubernetes/Helm | MISSING |
| Terraform/CloudFormation | MISSING |
| systemd / reverse proxy config | MISSING |
| Deployment manifest | MISSING |
| DNS/TLS implementation | MISSING; runbook only |
| Runtime server | IMPLEMENTED: Node `http` process |
| Default bind | `127.0.0.1:3000` — good for sidecar/local use |
| Public-host runbook | IMPLEMENTED as documentation: `docs/deployment/public-host-grants-salesos-se.v1.md` |
| Storage | local filesystem JSON, `SALESOS_GRANTS_RUNTIME_DIR` override |
| Backup | local `.bak` transactional copy only |

## Environment/config surface

`SALESOS_GRANTS_*` config includes API key, CORS, body limit, catalog/data/runtime/web dirs, public origin/host, HSTS/frame ancestors, request logging, capabilities and webhook policy/allowlist. No `.env.example` exists. The runbook includes a non-secret template but is not machine-enforced.

## Environment differences

| Environment | Repository support | Assessment |
|---|---|---|
| Development | `npm install`, sample data, loopback server, VS Code settings | IMPLEMENTED |
| Test | Node test + TZ matrix, isolated temp runtime dirs | IMPLEMENTED |
| CI | GitHub workflow plus local replacement script | PARTIAL — hosted runner fails |
| Staging | No config/deployment/environment model | MISSING |
| Production | Public-host prose runbook only | PARTIAL / NOT VERIFIED |

## Runtime validation

**RUNTIME VERIFIED locally 2026-09-21:** server built from `lib/`, bound to `0.0.0.0:3100` for audit only, with API key and `block-private`. `/health` returned `ok`, 22 grants and 7 agents; unauthenticated `/v1/stats` was 401; authenticated grant read succeeded; loopback webhook registration was rejected; CSP/request-id headers were present.

**NOT VERIFIED:** DNS, certificate issuance, reverse proxy, HSTS at public hostname, firewall, process manager, logs/metrics shipping, backups, restore and external reachability.

## INFRA-001 — HIGH — Ingen deploybar/infrastrukturell implementation för den dokumenterade publika ytan

- **Files:** repository-wide artifact scan; runbook `docs/deployment/public-host-grants-salesos-se.v1.md`; runtime `src/api/server.ts:1185-1199`.
- **Observed behavior:** public host `grants.salesos.se` är ett dokumenterat mål, men repo saknar Docker/systemd/proxy/IaC/DNS/TLS/secret-manager/backup/monitoring config. En manuell operator måste korrekt sätta säkerhetskritiska env-vars.
- **Impact:** deployment är inte reproducerbar eller verifierbar; en miss kan direkt realisera SEC-001/SEC-002 och data/availability risker.
- **Risk / effort:** HIGH / MEDIUM–HIGH.
- **Confidence:** HIGH.
- **Action:** äg detta i infra-repo eller här, men skapa en versionerad production profile: private bind, proxy policy, secret injection, liveness/readiness, egress/firewall, durable storage/backup, rollout/rollback och post-deploy checks.

## Infra rekommendation

- **Kort sikt:** håll processen loopback-only bakom en autentiserande SalesOS backend/proxy; bind inte direkt publikt.
- **Mellan sikt:** gör deployment config-as-code och validera env vid start.
- **Lång sikt:** separera stateless engine från stateful service/job runner; lägg operationsansvar där CRM/system of record finns.
