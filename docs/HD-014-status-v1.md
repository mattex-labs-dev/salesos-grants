# HD-014 — Status / Decision note

> **Current status (2026-10-21):** Standalone Grants product **plus optional SalesOS module**.
> Human 2026-10-10 restricted standalone runtime still applies to independent deployment.
> Later 2026-10-21 Human clarification supersedes the "no SalesOS integration" interpretation,
> but does NOT enable T-051 host mode, sidecar runtime writes or live dispatch.
> SalesOS already owns its own CRM persistence and grants entitlement; default disabled.
> **Last reviewed:** 2026-10-11. **Canonical record:** `HUMAN-DECISIONS.md` → HD-014.
> **This note supersedes:** the contradictory 2026-09-16 option-B status recorded by an earlier agent session. That note was not the final product decision.

## Decision (Human, 2026-10-10)

The Human selected **“Säker fristående sidotjänst”**:

- Keep `salesos-grants` as a standalone sidecar; do not wire SalesOS/CRM persistence or transmit local runtime records to a host system.
- Keep the existing local JSON runtime on the persistent volume for the single-sidecar deployment. Treat the data as potentially sensitive operator-managed state, not as the SalesOS system of record.
- Keep the existing shared API key, injected from the host secret store, for trusted operators. Do not add per-user identity, RBAC or tenant isolation to this service under this decision.
- Keep `SALESOS_GRANTS_LIVE_DISPATCH_ENABLED=0`. Dry-run previews remain available; no real webhook sends are authorized.
- Bind to loopback behind the TLS-terminating proxy for the planned `grants.salesos.se` deployment. Retain the existing public-start controls and `block-private` webhook policy.
- Leave the T-051 host adapter and host-mode capabilities in place but disabled. They are a future extension point, not an active integration.

This resolves the standalone-versus-integration choice only. It does **not** authorize multi-user or multi-tenant use, a CRM/DB migration, outbound delivery, or a production deployment on infrastructure that has not passed its own checks.

## Effect on tasks

- **T-014 — SalesOS persistence/channel integration:** deferred; no host repository or CRM contract is needed for the chosen standalone scope.
- **T-032 — live webhook deployment:** deferred while live dispatch is off. Public deployment must still set `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private`; do not add an allowlist until a real receiver is separately approved.
- **T-051 — host adapter boundary:** retained and dormant behind the default-OFF capability flag.
- The shared key and file runtime are accepted constraints only for a restricted, single-sidecar, trusted-operator deployment. Revisit with a new Human decision before adding multi-user access, tenants, or a host-owned data flow.

## Prior history and controls

- On 2026-09-11 the Human asked to keep HD-014 waiting. On 2026-09-16 another agent session recorded option B as DECIDED, while the canonical `HUMAN-DECISIONS.md` remained OPEN. That conflict is resolved by the explicit 2026-10-10 Human choice above; the older option-B note is superseded.
- T-051 already added the single capability mechanism in `src/capabilities.ts` and the stateless adapter in `src/host/*`. No new flags, migration, secret, grant fact or live wiring are authorized here.
- The external DNS/TLS/proxy/backup/monitoring verification (`INFRA-TARGET-HOST-VERIFY-001`) remains outside this repository and is not claimed as completed.
- GitHub hosted CI is separately blocked by BL-014; current local verification does not set branch protection or replace the required hosted checks.
