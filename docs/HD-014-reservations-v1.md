# HD-014 reservations — standalone decision (2026-10-10)

> Last reviewed 2026-10-11; canonical outcome: `HUMAN-DECISIONS.md` → HD-014.

> **Status:** The Human selected the restricted standalone sidecar model. Canonical outcome: `HUMAN-DECISIONS.md` → HD-014; summary: `docs/HD-014-status-v1.md`.
> The 2026-09-16 option-B integration note is superseded. No live host integration is authorized.

## Active deployment boundary

- Keep the JSON runtime on the persistent volume for one sidecar instance; the local store is not the SalesOS system of record. It may contain sensitive company/application information and needs operator-managed access control and backups.
- Keep the shared `SALESOS_GRANTS_API_KEY` in the host secret store. It is a bearer secret for trusted operators, not user identity, RBAC or tenant isolation.
- Keep `SALESOS_GRANTS_HOST_ADAPTER_ENABLED=0` and `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0`. Standalone local writes continue to be protected by the API key; `SALESOS_GRANTS_RUNTIME_WRITES_ENABLED` gates writes only after host mode is enabled.
- Bind the service to loopback behind the TLS-terminating proxy. Public exposure must retain the startup requirements: 32-byte-minimum API key, HTTPS public origin, exact same-origin CORS and `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`.
- Do not configure a webhook allowlist or real receiver until a future Human decision explicitly authorizes live dispatch.

## Dormant future integration boundary

The T-051 contract and `src/host/adapter.ts` remain implemented for possible future use. If the product later needs a SalesOS/CRM integration, obtain a new Human decision that names the data contract, identity ownership, persistence/migration and allowed data flow before enabling the host adapter. Do not infer these from the existing contract alone.

## External work not completed here

DNS, certificates, proxy/firewall, encrypted off-host backups, monitoring, deployment verification and GitHub Actions runner provisioning are external operator tasks. Their presence or success is not asserted by this document. Hosted CI remains tracked in `BLOCKERS.md` (BL-003/BL-014).
